package com.golf.tournament.service;

import com.golf.tournament.dto.account.AccountImportResponse;
import com.golf.tournament.exception.BadRequestException;
import com.golf.tournament.exception.ResourceNotFoundException;
import com.golf.tournament.model.Course;
import com.golf.tournament.repository.CourseRepository;
import com.golf.tournament.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class AccountSheetUpdateService {

    static final String MISSING_LINK_MESSAGE = "El link de la planilla publica no existe";
    static final String NO_PERMISSION_MESSAGE = "La planilla publica no tiene los permisos necesarios para ser procesada";
    static final String GENERIC_MESSAGE = "Error al intentar procesar la planilla publica";

    private static final Pattern SHEET_ID = Pattern.compile("/spreadsheets/d/([a-zA-Z0-9-_]+)");
    private static final int MAX_BYTES = 20 * 1024 * 1024;

    private final AccountService accountService;
    private final CourseRepository courseRepository;
    private final CurrentUserProvider currentUserProvider;

    public AccountImportResponse updateFromSheet(Long requestedCourseId) {
        Long courseId = currentUserProvider.resolveAccountsCourseId(requestedCourseId);
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));
        String url = course.getAccountsSheetUrl();
        if (url == null || url.isBlank()) {
            throw new BadRequestException(MISSING_LINK_MESSAGE);
        }
        try {
            byte[] file = downloadPublicSheet(url.trim());
            return accountService.importFromStream(new ByteArrayInputStream(file), courseId);
        } catch (BadRequestException e) {
            if (MISSING_LINK_MESSAGE.equals(e.getMessage()) || NO_PERMISSION_MESSAGE.equals(e.getMessage())) {
                throw e;
            }
            log.warn("Error procesando la planilla de cuentas del club {}: {}", course.getNombre(), e.getMessage());
            throw new BadRequestException(GENERIC_MESSAGE);
        } catch (Exception e) {
            log.warn("Error descargando la planilla de cuentas del club {}: {}", course.getNombre(), e.getMessage());
            throw new BadRequestException(GENERIC_MESSAGE);
        }
    }

    private byte[] downloadPublicSheet(String sheetUrl) {
        Matcher matcher = SHEET_ID.matcher(sheetUrl);
        if (!matcher.find()) {
            throw new BadRequestException(GENERIC_MESSAGE);
        }
        String exportUrl = "https://docs.google.com/spreadsheets/d/" + matcher.group(1) + "/export?format=xlsx";
        try {
            HttpClient client = HttpClient.newBuilder()
                    .followRedirects(HttpClient.Redirect.NORMAL)
                    .connectTimeout(Duration.ofSeconds(20))
                    .build();
            HttpRequest request = HttpRequest.newBuilder(URI.create(exportUrl))
                    .timeout(Duration.ofSeconds(60))
                    .header("User-Agent", "Mozilla/5.0")
                    .GET()
                    .build();
            HttpResponse<byte[]> response = client.send(request, HttpResponse.BodyHandlers.ofByteArray());
            byte[] body = response.body() != null ? response.body() : new byte[0];
            String contentType = response.headers().firstValue("content-type").orElse("");
            int status = response.statusCode();
            if (status == 401 || status == 403 || isHtml(contentType, body)) {
                throw new BadRequestException(NO_PERMISSION_MESSAGE);
            }
            if (status != 200 || !isXlsx(body) || body.length > MAX_BYTES) {
                throw new BadRequestException(GENERIC_MESSAGE);
            }
            return body;
        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            throw new BadRequestException(GENERIC_MESSAGE);
        }
    }

    private boolean isHtml(String contentType, byte[] body) {
        if (contentType.toLowerCase().contains("text/html")) {
            return true;
        }
        if (body.length == 0) {
            return false;
        }
        int start = 0;
        if (body.length >= 3 && (body[0] & 0xFF) == 0xEF) {
            start = 3;
        }
        while (start < body.length && (body[start] == ' ' || body[start] == '\n' || body[start] == '\r' || body[start] == '\t')) {
            start++;
        }
        return start < body.length && body[start] == '<';
    }

    private boolean isXlsx(byte[] body) {
        return body.length >= 4 && body[0] == 'P' && body[1] == 'K';
    }
}

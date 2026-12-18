package com.golf.tournament.service;

import com.golf.tournament.dto.player.BulkUpdateResponse;
import com.golf.tournament.exception.BadRequestException;
import com.golf.tournament.exception.ResourceNotFoundException;
import com.golf.tournament.model.Course;
import com.golf.tournament.repository.CourseRepository;
import com.golf.tournament.security.CurrentUserProvider;
import com.golf.tournament.security.SystemProcessRunner;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

import java.io.ByteArrayInputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class HcpSheetUpdateService {

    static final String SUPERADMIN_MESSAGE = "Debe ingresar con un usuario con club asignado";
    static final String MISSING_LINK_MESSAGE = "El link de la planilla publica no existe";
    static final String NO_PERMISSION_MESSAGE = "La planilla publica no tiene los permisos necesarios para ser procesada";
    static final String GENERIC_MESSAGE = "Error al intentar procesar la planilla publica";

    private static final Pattern SHEET_ID = Pattern.compile("/spreadsheets/d/([a-zA-Z0-9-_]+)");
    private static final int MAX_BYTES = 20 * 1024 * 1024;

    private final PlayerService playerService;
    private final CourseRepository courseRepository;
    private final CurrentUserProvider currentUserProvider;
    private final SystemProcessRunner systemProcessRunner;

    /**
     * Descarga la planilla pública configurada en el club del usuario logueado
     * y corre la misma actualización masiva que la carga manual.
     */
    public BulkUpdateResponse updateFromCurrentClub() {
        if (currentUserProvider.isSuperAdmin() || currentUserProvider.getCurrentCourseId() == null) {
            throw new BadRequestException(SUPERADMIN_MESSAGE);
        }
        Course course = courseRepository.findById(currentUserProvider.getCurrentCourseId())
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", currentUserProvider.getCurrentCourseId()));
        return updateCourse(course);
    }

    /**
     * Todos los jueves a las 9:00, hora de Argentina. Recorre los clubes que tengan
     * un link de planilla y aplica la misma actualización que la carga manual.
     */
    @Scheduled(cron = "0 0 9 * * THU", zone = "America/Argentina/Buenos_Aires")
    public void updateAllConfiguredClubs() {
        systemProcessRunner.run(() -> {
            List<Course> courses = courseRepository.findWithHcpSheetUrl();
            log.info("Actualización semanal de HCP: {} clubes con planilla", courses.size());
            for (Course course : courses) {
                try {
                    BulkUpdateResponse result = updateCourse(course);
                    log.info(
                            "Planilla de HCP aplicada al club {}: creados={}, actualizados={}, no procesadas={}",
                            course.getNombre(),
                            result.getCreados(),
                            result.getActualizados(),
                            result.getMatriculasNoProcesadas() != null ? result.getMatriculasNoProcesadas().size() : 0);
                } catch (Exception e) {
                    log.warn("No se pudo actualizar la planilla de HCP del club {}: {}", course.getNombre(), e.getMessage());
                }
            }
        });
    }

    private BulkUpdateResponse updateCourse(Course course) {
        String url = course.getHcpSheetUrl();
        if (url == null || url.isBlank()) {
            throw new BadRequestException(MISSING_LINK_MESSAGE);
        }
        try {
            byte[] file = downloadPublicSheet(url.trim());
            return playerService.bulkUpdatePlayers(new ByteArrayInputStream(file));
        } catch (BadRequestException e) {
            if (MISSING_LINK_MESSAGE.equals(e.getMessage()) || NO_PERMISSION_MESSAGE.equals(e.getMessage())) {
                throw e;
            }
            log.warn("Error procesando la planilla de HCP del club {}: {}", course.getNombre(), e.getMessage());
            throw new BadRequestException(GENERIC_MESSAGE);
        } catch (Exception e) {
            log.warn("Error descargando la planilla de HCP del club {}: {}", course.getNombre(), e.getMessage());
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

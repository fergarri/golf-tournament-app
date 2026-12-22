package com.golf.tournament.service;

import com.golf.tournament.dto.account.AccountImportItemDTO;
import com.golf.tournament.dto.account.AccountImportResponse;
import com.golf.tournament.dto.account.AccountPlayerDTO;
import com.golf.tournament.dto.account.AccountStatementDTO;
import com.golf.tournament.dto.account.MembershipPaymentDTO;
import com.golf.tournament.dto.account.PublicAccountPaymentDTO;
import com.golf.tournament.dto.account.PublicAccountStatementDTO;
import com.golf.tournament.dto.account.SaveMembershipPaymentRequest;
import com.golf.tournament.dto.account.UpdateMembershipPaymentRequest;
import com.golf.tournament.exception.BadRequestException;
import com.golf.tournament.exception.DuplicateResourceException;
import com.golf.tournament.exception.ResourceNotFoundException;
import com.golf.tournament.model.Course;
import com.golf.tournament.model.MembershipPayment;
import com.golf.tournament.model.Player;
import com.golf.tournament.repository.CourseRepository;
import com.golf.tournament.repository.MembershipPaymentRepository;
import com.golf.tournament.repository.PlayerRepository;
import com.golf.tournament.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.DateUtil;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.usermodel.Workbook;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.text.Normalizer;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

@Slf4j
@Service
@RequiredArgsConstructor
public class AccountService {

    static final int MIN_YEAR = 1990;
    static final int MAX_YEAR = 2080;
    private static final Pattern NON_NAME_CHARS = Pattern.compile("[^a-z0-9 ]+");
    private static final Pattern MULTI_SPACE = Pattern.compile("\\s+");

    private final PlayerRepository playerRepository;
    private final CourseRepository courseRepository;
    private final MembershipPaymentRepository paymentRepository;
    private final CurrentUserProvider currentUserProvider;

    @Transactional(readOnly = true)
    public AccountStatementDTO getStatement(Integer year, Long requestedCourseId) {
        Long courseId = currentUserProvider.resolveAccountsCourseId(requestedCourseId);
        int resolvedYear = requireYear(year);
        courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));

        List<AccountPlayerDTO> players = playerRepository.findByCourse_IdOrderByApellidoAscNombreAsc(courseId)
                .stream()
                .map(player -> AccountPlayerDTO.builder()
                        .id(player.getId())
                        .matricula(player.getMatricula())
                        .nombre(player.getNombre())
                        .apellido(player.getApellido())
                        .build())
                .toList();

        List<MembershipPaymentDTO> payments = paymentRepository.findActiveByCourseAndYear(courseId, resolvedYear)
                .stream()
                .map(this::toDTO)
                .toList();

        return AccountStatementDTO.builder()
                .year(resolvedYear)
                .courseId(courseId)
                .players(players)
                .payments(payments)
                .build();
    }

    @Transactional
    public MembershipPaymentDTO createPayment(SaveMembershipPaymentRequest request) {
        Long courseId = currentUserProvider.resolveAccountsCourseId(request.getCourseId());
        int year = requireYear(request.getYear());
        int month = requireMonth(request.getMonth());
        Player player = requireClubPlayer(request.getPlayerId(), courseId);
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));

        if (paymentRepository.findByPlayerIdAndCourseIdAndFeeYearAndFeeMonthAndDeletedAtIsNull(
                player.getId(), courseId, year, month).isPresent()) {
            throw new DuplicateResourceException("Esa cuota ya está paga");
        }

        MembershipPayment payment = MembershipPayment.builder()
                .player(player)
                .course(course)
                .feeYear(year)
                .feeMonth(month)
                .amount(request.getAmount())
                .paymentDate(request.getPaymentDate())
                .build();
        payment = paymentRepository.save(payment);
        log.info("Cuota marcada como paga: player={}, year={}, month={}", player.getId(), year, month);
        return toDTO(payment);
    }

    @Transactional
    public MembershipPaymentDTO updatePayment(Long id, UpdateMembershipPaymentRequest request) {
        MembershipPayment payment = requireActivePayment(id);
        payment.setAmount(request.getAmount());
        payment.setPaymentDate(request.getPaymentDate());
        payment = paymentRepository.save(payment);
        log.info("Pago actualizado: {}", id);
        return toDTO(payment);
    }

    @Transactional
    public void cancelPayment(Long id) {
        MembershipPayment payment = requireActivePayment(id);
        payment.setDeletedAt(LocalDateTime.now());
        paymentRepository.save(payment);
        log.info("Pago cancelado (borrado lógico): {}", id);
    }

    @Transactional
    public AccountImportResponse importFromFile(MultipartFile file, Long requestedCourseId) {
        try {
            return importFromStream(file.getInputStream(), requestedCourseId);
        } catch (IOException e) {
            throw new BadRequestException("Error procesando archivo Excel: " + e.getMessage());
        }
    }

    @Transactional
    public AccountImportResponse importFromStream(InputStream inputStream, Long requestedCourseId) {
        Long courseId = currentUserProvider.resolveAccountsCourseId(requestedCourseId);
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));

        List<AccountImportItemDTO> marked = new ArrayList<>();
        Set<String> seenInstallments = new HashSet<>();
        List<Player> clubPlayers = playerRepository.findByCourse_IdOrderByApellidoAscNombreAsc(courseId);

        try (Workbook workbook = new XSSFWorkbook(inputStream)) {
            Sheet sheet = workbook.getSheetAt(0);
            Row headerRow = sheet.getRow(0);
            if (headerRow == null) {
                throw new BadRequestException("La planilla no tiene encabezados");
            }
            Map<String, Integer> columns = headerIndexMap(headerRow);
            requireColumns(columns, "fecha", "importe", "cuit", "mes", "año", "apellido_nombre");

            for (int i = 1; i <= sheet.getLastRowNum(); i++) {
                Row row = sheet.getRow(i);
                if (row == null) {
                    continue;
                }
                try {
                    String cuit = PlayerService.normalizeCuit(cellAsString(row, columns.get("cuit")));
                    String sheetName = cellAsString(row, columns.get("apellido_nombre"));
                    Integer month = parseInteger(cellAsString(row, columns.get("mes")));
                    Integer year = parseInteger(cellAsString(row, columns.get("año")));
                    if (month == null || year == null) {
                        continue;
                    }
                    if (month < 1 || month > 12 || year < MIN_YEAR || year > MAX_YEAR) {
                        continue;
                    }
                    if (cuit == null && (sheetName == null || sheetName.isBlank())) {
                        continue;
                    }

                    Player player = findPlayerByCuit(clubPlayers, cuit);
                    String matchType = player != null ? "CUIT" : null;
                    if (player == null) {
                        player = findUniquePlayerByName(clubPlayers, sheetName);
                        if (player != null) {
                            matchType = "NOMBRE";
                        }
                    }
                    if (player == null) {
                        continue;
                    }

                    String installmentKey = player.getId() + "|" + year + "|" + month;
                    if (!seenInstallments.add(installmentKey)) {
                        continue;
                    }
                    if (paymentRepository.findByPlayerIdAndCourseIdAndFeeYearAndFeeMonthAndDeletedAtIsNull(
                            player.getId(), courseId, year, month).isPresent()) {
                        continue;
                    }

                    LocalDate paymentDate = parsePaymentDate(row, columns.get("fecha"));
                    BigDecimal amount = parseAmount(row, columns.get("importe"));
                    if (paymentDate == null || amount == null || amount.compareTo(BigDecimal.ZERO) <= 0) {
                        continue;
                    }
                    String detail = cellAsString(row, columns.get("detalle"));

                    MembershipPayment payment = MembershipPayment.builder()
                            .player(player)
                            .course(course)
                            .feeYear(year)
                            .feeMonth(month)
                            .amount(amount)
                            .paymentDate(paymentDate)
                            .detail(detail)
                            .build();
                    paymentRepository.save(payment);
                    marked.add(AccountImportItemDTO.builder()
                            .matricula(player.getMatricula())
                            .nombre(player.getNombre())
                            .apellido(player.getApellido())
                            .month(month)
                            .year(year)
                            .amount(amount)
                            .paymentDate(paymentDate)
                            .matchType(matchType)
                            .build());
                } catch (Exception e) {
                    log.warn("Fila {} de la planilla de cuentas no procesada: {}", i + 1, e.getMessage());
                }
            }
        } catch (BadRequestException e) {
            throw e;
        } catch (Exception e) {
            log.error("Error procesando planilla de cuentas: {}", e.getMessage());
            throw new BadRequestException("Error procesando archivo Excel: " + e.getMessage());
        }

        return AccountImportResponse.builder().pagosMarcados(marked).build();
    }

    @Transactional(readOnly = true)
    public PublicAccountStatementDTO getPublicStatement(String matricula, Integer year) {
        String trimmedMatricula = matricula == null ? "" : matricula.trim();
        if (trimmedMatricula.isBlank()) {
            throw new BadRequestException("Ingresá tu matrícula");
        }
        int resolvedYear = requireYear(year);
        Player player = playerRepository.findByMatriculaWithCourse(trimmedMatricula)
                .orElseThrow(() -> new ResourceNotFoundException("No se encontró un socio con esa matrícula"));
        if (player.getCourse() == null) {
            throw new BadRequestException("Este socio no tiene estado de cuenta");
        }

        Long courseId = player.getCourse().getId();
        List<PublicAccountPaymentDTO> payments = paymentRepository
                .findActiveByPlayerAndCourseAndYear(player.getId(), courseId, resolvedYear)
                .stream()
                .map(payment -> PublicAccountPaymentDTO.builder()
                        .month(payment.getFeeMonth())
                        .amount(payment.getAmount())
                        .build())
                .toList();

        return PublicAccountStatementDTO.builder()
                .year(resolvedYear)
                .matricula(player.getMatricula())
                .nombre(player.getNombre())
                .apellido(player.getApellido())
                .courseId(courseId)
                .courseName(player.getCourse().getNombre())
                .payments(payments)
                .build();
    }

    private MembershipPayment requireActivePayment(Long id) {
        currentUserProvider.assertCanManageAccounts();
        MembershipPayment payment = paymentRepository.findByIdAndDeletedAtIsNull(id)
                .orElseThrow(() -> new ResourceNotFoundException("Pago", "id", id));
        currentUserProvider.assertClubAccess(payment.getCourse().getId());
        return payment;
    }

    private Player requireClubPlayer(Long playerId, Long courseId) {
        if (playerId == null) {
            throw new BadRequestException("El socio es obligatorio");
        }
        Player player = playerRepository.findById(playerId)
                .orElseThrow(() -> new ResourceNotFoundException("Player", "id", playerId));
        if (player.getCourse() == null || !courseId.equals(player.getCourse().getId())) {
            throw new BadRequestException("El socio no pertenece al club seleccionado");
        }
        return player;
    }

    private int requireYear(Integer year) {
        if (year == null || year < MIN_YEAR || year > MAX_YEAR) {
            throw new BadRequestException("El año debe estar entre 1990 y 2080");
        }
        return year;
    }

    private int requireMonth(Integer month) {
        if (month == null || month < 1 || month > 12) {
            throw new BadRequestException("El mes debe estar entre 1 y 12");
        }
        return month;
    }

    private MembershipPaymentDTO toDTO(MembershipPayment payment) {
        return MembershipPaymentDTO.builder()
                .id(payment.getId())
                .playerId(payment.getPlayer().getId())
                .year(payment.getFeeYear())
                .month(payment.getFeeMonth())
                .amount(payment.getAmount())
                .paymentDate(payment.getPaymentDate())
                .detail(payment.getDetail())
                .build();
    }

    private Map<String, Integer> headerIndexMap(Row headerRow) {
        Map<String, Integer> map = new HashMap<>();
        for (Cell cell : headerRow) {
            String name = cellAsString(headerRow, cell.getColumnIndex());
            if (name == null || name.isBlank()) {
                continue;
            }
            map.put(normalizeHeader(name), cell.getColumnIndex());
        }
        return map;
    }

    private void requireColumns(Map<String, Integer> columns, String... names) {
        for (String name : names) {
            if (!columns.containsKey(name)) {
                throw new BadRequestException("Falta la columna " + name + " en la planilla");
            }
        }
    }

    private String normalizeHeader(String name) {
        String normalized = name.trim().toLowerCase(Locale.ROOT);
        if ("ano".equals(normalized)) {
            return "año";
        }
        if ("apellido nombre".equals(normalized) || "apellido-nombre".equals(normalized)) {
            return "apellido_nombre";
        }
        return normalized;
    }

    private Player findPlayerByCuit(List<Player> clubPlayers, String cuit) {
        if (cuit == null) {
            return null;
        }
        Player match = null;
        for (Player player : clubPlayers) {
            if (cuit.equals(player.getCuit())) {
                if (match != null) {
                    return null;
                }
                match = player;
            }
        }
        return match;
    }

    /**
     * Busca un único socio cuyo nombre coincida con el texto de la planilla.
     * No parte el apellido compuesto: compara contra apellido + nombre ya guardados.
     * Si hay más de un socio con el mismo apellido y nombre, no se asigna.
     */
    private Player findUniquePlayerByName(List<Player> clubPlayers, String sheetName) {
        String normalizedSheet = normalizePersonName(sheetName);
        if (normalizedSheet.isBlank()) {
            return null;
        }
        String compactSheet = normalizedSheet.replace(" ", "");

        List<Player> exactMatches = new ArrayList<>();
        List<Player> prefixMatches = new ArrayList<>();
        List<Player> shortNameMatches = new ArrayList<>();
        for (Player player : clubPlayers) {
            String fullName = normalizePersonName(player.getApellido() + " " + player.getNombre());
            String reverseName = normalizePersonName(player.getNombre() + " " + player.getApellido());
            if (fullName.isBlank()) {
                continue;
            }
            String compactFull = fullName.replace(" ", "");
            String compactReverse = reverseName.replace(" ", "");
            if (normalizedSheet.equals(fullName)
                    || normalizedSheet.equals(reverseName)
                    || compactSheet.equals(compactFull)
                    || compactSheet.equals(compactReverse)) {
                exactMatches.add(player);
            } else if (normalizedSheet.startsWith(fullName + " ")
                    || normalizedSheet.startsWith(reverseName + " ")) {
                prefixMatches.add(player);
            } else if (matchesShortName(normalizedSheet, player)) {
                shortNameMatches.add(player);
            }
        }
        if (exactMatches.size() == 1) {
            return uniqueNameOrNull(clubPlayers, exactMatches.get(0));
        }
        if (!exactMatches.isEmpty()) {
            return null;
        }
        if (!prefixMatches.isEmpty()) {
            int longest = prefixMatches.stream()
                    .mapToInt(player -> normalizePersonName(player.getApellido() + " " + player.getNombre()).length())
                    .max()
                    .orElse(0);
            List<Player> longestMatches = prefixMatches.stream()
                    .filter(player -> normalizePersonName(player.getApellido() + " " + player.getNombre()).length() == longest)
                    .toList();
            return longestMatches.size() == 1 ? uniqueNameOrNull(clubPlayers, longestMatches.get(0)) : null;
        }
        return shortNameMatches.size() == 1 ? uniqueNameOrNull(clubPlayers, shortNameMatches.get(0)) : null;
    }

    /**
     * Coincide apellido + primer nombre, por ejemplo "Garrido Fernando-Vita Digital SRL"
     * con el socio Garrido / Fernando Manuel.
     */
    private boolean matchesShortName(String normalizedSheet, Player player) {
        String shortName = shortPersonName(player);
        if (shortName.isBlank()) {
            return false;
        }
        return normalizedSheet.equals(shortName) || normalizedSheet.startsWith(shortName + " ");
    }

    private String shortPersonName(Player player) {
        String apellido = normalizePersonName(player.getApellido());
        String nombre = normalizePersonName(player.getNombre());
        if (apellido.isBlank() || nombre.isBlank()) {
            return "";
        }
        String firstName = nombre.split(" ")[0];
        return (apellido + " " + firstName).trim();
    }

    /** Si hay otro socio con el mismo apellido y nombre, la coincidencia es ambigua. */
    private Player uniqueNameOrNull(List<Player> clubPlayers, Player candidate) {
        String candidateName = normalizePersonName(candidate.getApellido() + " " + candidate.getNombre());
        long sameNameCount = clubPlayers.stream()
                .filter(player -> candidateName.equals(
                        normalizePersonName(player.getApellido() + " " + player.getNombre())))
                .count();
        return sameNameCount == 1 ? candidate : null;
    }

    private String normalizePersonName(String value) {
        if (value == null) {
            return "";
        }
        String normalized = Normalizer.normalize(value, Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "")
                .toLowerCase(Locale.ROOT)
                .replace('-', ' ');
        normalized = NON_NAME_CHARS.matcher(normalized).replaceAll(" ");
        return MULTI_SPACE.matcher(normalized).replaceAll(" ").trim();
    }

    private String cellAsString(Row row, Integer columnIndex) {
        if (columnIndex == null) {
            return null;
        }
        Cell cell = row.getCell(columnIndex);
        if (cell == null) {
            return null;
        }
        return switch (cell.getCellType()) {
            case STRING -> {
                String value = cell.getStringCellValue();
                yield value != null ? value.trim() : null;
            }
            case NUMERIC -> {
                if (DateUtil.isCellDateFormatted(cell)) {
                    yield cell.getLocalDateTimeCellValue().toLocalDate().toString();
                }
                double numericValue = cell.getNumericCellValue();
                if (numericValue == (long) numericValue) {
                    yield String.valueOf((long) numericValue);
                }
                yield String.valueOf(numericValue);
            }
            case BOOLEAN -> String.valueOf(cell.getBooleanCellValue());
            default -> null;
        };
    }

    private LocalDate parsePaymentDate(Row row, Integer columnIndex) {
        if (columnIndex == null) {
            return null;
        }
        Cell cell = row.getCell(columnIndex);
        if (cell == null) {
            return null;
        }
        if (cell.getCellType() == org.apache.poi.ss.usermodel.CellType.NUMERIC) {
            if (DateUtil.isCellDateFormatted(cell)) {
                return cell.getLocalDateTimeCellValue().toLocalDate();
            }
            double serial = cell.getNumericCellValue();
            if (serial >= 20000 && serial <= 80000) {
                return DateUtil.getLocalDateTime(serial).toLocalDate();
            }
        }
        String raw = cellAsString(row, columnIndex);
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return LocalDate.parse(raw, DateTimeFormatter.ofPattern("MM/dd/yyyy"));
        } catch (DateTimeParseException ignored) {
            try {
                return LocalDate.parse(raw);
            } catch (DateTimeParseException e) {
                return null;
            }
        }
    }

    private BigDecimal parseAmount(Row row, Integer columnIndex) {
        String raw = cellAsString(row, columnIndex);
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return new BigDecimal(raw.replace(",", "."));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    private Integer parseInteger(String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        try {
            return new BigDecimal(raw.replace(",", ".")).intValue();
        } catch (NumberFormatException e) {
            return null;
        }
    }
}

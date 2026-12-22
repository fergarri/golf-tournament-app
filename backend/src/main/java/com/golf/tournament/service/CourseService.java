package com.golf.tournament.service;

import com.golf.tournament.dto.course.CourseCatalogDTO;
import com.golf.tournament.dto.course.CourseDTO;
import com.golf.tournament.dto.course.CourseTeeDTO;
import com.golf.tournament.dto.course.CreateCourseRequest;
import com.golf.tournament.dto.course.HoleDTO;
import com.golf.tournament.dto.course.UpdateAccountSheetUrlRequest;
import com.golf.tournament.dto.course.UpdateHcpSheetUrlRequest;
import com.golf.tournament.exception.BadRequestException;
import com.golf.tournament.exception.ResourceNotFoundException;
import com.golf.tournament.model.*;
import com.golf.tournament.repository.*;
import com.golf.tournament.security.CurrentUserProvider;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class CourseService {

    private final CourseRepository courseRepository;
    private final CourseTeeRepository courseTeeRepository;
    private final HoleRepository holeRepository;
    private final HoleDistanceRepository holeDistanceRepository;
    private final HandicapConversionRepository handicapConversionRepository;
    private final TournamentRepository tournamentRepository;
    private final ScorecardRepository scorecardRepository;
    private final CurrentUserProvider currentUserProvider;

    @Transactional(readOnly = true)
    public List<CourseDTO> getAllCourses() {
        List<Course> courses;
        if (currentUserProvider.isSuperAdmin()) {
            courses = courseRepository.findAll();
        } else {
            Long courseId = currentUserProvider.getCurrentCourseId();
            courses = courseId != null
                    ? courseRepository.findById(courseId).map(List::of).orElse(List.of())
                    : List.of();
        }
        return courses.stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    /**
     * Nombres de todos los campos, sin filtrar por el club del usuario. El alta de
     * un jugador puede asociarlo a cualquier club; administrar un campo ajeno sigue
     * bloqueado en el resto de los endpoints.
     */
    @Transactional(readOnly = true)
    public List<CourseCatalogDTO> getCourseCatalog() {
        return courseRepository.findCatalog();
    }

    @Transactional(readOnly = true)
    public CourseDTO getCourseById(Long id) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", id));
        currentUserProvider.assertClubAccess(course.getId());
        return convertToDTO(course);
    }

    @Transactional(readOnly = true)
    public List<CourseDTO> searchCourses(String search) {
        return courseRepository.searchCourses(search).stream()
                .map(this::convertToDTO)
                .collect(Collectors.toList());
    }

    @Transactional
    public CourseDTO createCourse(CreateCourseRequest request) {
        Course course = Course.builder()
                .nombre(request.getNombre())
                .pais(request.getPais())
                .provincia(request.getProvincia())
                .ciudad(request.getCiudad())
                .cantidadHoyos(request.getCantidadHoyos())
                .courseRating(request.getCourseRating())
                .slopeRating(request.getSlopeRating())
                .build();

        course = courseRepository.save(course);
        log.info("Course created with id: {}", course.getId());
        return convertToDTO(course);
    }

    @Transactional
    public CourseDTO updateCourse(Long id, CreateCourseRequest request) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", id));
        currentUserProvider.assertClubAccess(course.getId());

        course.setNombre(request.getNombre());
        course.setPais(request.getPais());
        course.setProvincia(request.getProvincia());
        course.setCiudad(request.getCiudad());
        course.setCantidadHoyos(request.getCantidadHoyos());
        course.setCourseRating(request.getCourseRating());
        course.setSlopeRating(request.getSlopeRating());

        course = courseRepository.save(course);
        log.info("Course updated with id: {}", course.getId());
        return convertToDTO(course);
    }

    @Transactional
    public CourseDTO updateHcpSheetUrl(Long id, UpdateHcpSheetUrlRequest request) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", id));
        currentUserProvider.assertClubAccess(course.getId());
        currentUserProvider.assertCanManageAccounts();

        String url = normalizeSheetUrl(request.getHcpSheetUrl());
        course.setHcpSheetUrl(url);
        course = courseRepository.save(course);
        log.info("HCP sheet URL updated for course {}", course.getId());
        return convertToDTO(course);
    }

    @Transactional
    public CourseDTO updateAccountSheetUrl(Long id, UpdateAccountSheetUrlRequest request) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", id));
        currentUserProvider.assertClubAccess(course.getId());
        currentUserProvider.assertCanManageAccounts();

        String url = normalizeSheetUrl(request.getAccountsSheetUrl());
        course.setAccountsSheetUrl(url);
        course = courseRepository.save(course);
        log.info("Accounts sheet URL updated for course {}", course.getId());
        return convertToDTO(course);
    }

    private String normalizeSheetUrl(String rawUrl) {
        String url = rawUrl == null ? null : rawUrl.trim();
        if (url != null && url.isEmpty()) {
            url = null;
        }
        if (url != null && !url.matches("https?://docs\\.google\\.com/spreadsheets/\\S+")) {
            throw new BadRequestException("El link tiene que ser una planilla pública de Google Sheets.");
        }
        return url;
    }

    @Transactional
    public void deleteCourse(Long id) {
        if (!courseRepository.existsById(id)) {
            throw new ResourceNotFoundException("Course", "id", id);
        }
        currentUserProvider.assertClubAccess(id);
        courseRepository.deleteById(id);
        log.info("Course deleted with id: {}", id);
    }

    @Transactional
    public CourseTeeDTO addTee(Long courseId, CourseTeeDTO teeDTO) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));
        currentUserProvider.assertClubAccess(course.getId());

        CourseTee tee = CourseTee.builder()
                .course(course)
                .nombre(teeDTO.getNombre())
                .grupo(teeDTO.getGrupo())
                .genero(normalizeTeeGenero(teeDTO.getGenero()))
                .active(true)
                .build();

        tee = courseTeeRepository.save(tee);
        log.info("Tee added to course {}: {}", courseId, tee.getId());
        return convertTeeToDTO(tee);
    }

    @Transactional
    public CourseTeeDTO updateTee(Long teeId, CourseTeeDTO teeDTO) {
        CourseTee tee = courseTeeRepository.findById(teeId)
                .orElseThrow(() -> new ResourceNotFoundException("CourseTee", "id", teeId));
        currentUserProvider.assertClubAccess(tee.getCourse().getId());

        tee.setNombre(teeDTO.getNombre());
        tee.setGrupo(teeDTO.getGrupo());
        tee.setGenero(normalizeTeeGenero(teeDTO.getGenero()));
        if (teeDTO.getActive() != null) {
            tee.setActive(teeDTO.getActive());
        }

        tee = courseTeeRepository.save(tee);
        log.info("Tee updated: {}", teeId);
        return convertTeeToDTO(tee);
    }

    @Transactional
    public void deleteTee(Long teeId) {
        CourseTee tee = courseTeeRepository.findById(teeId)
                .orElseThrow(() -> new ResourceNotFoundException("CourseTee", "id", teeId));
        currentUserProvider.assertClubAccess(tee.getCourse().getId());
        currentUserProvider.assertCanDelete();

        if (tournamentRepository.existsByAssignedTeeId(teeId)
                || scorecardRepository.existsByTeeId(teeId)) {
            throw new BadRequestException("No se puede eliminar porque está asignado a torneos o tarjetas");
        }

        handicapConversionRepository.deleteByTeeId(teeId);
        handicapConversionRepository.flush();
        holeDistanceRepository.deleteAll(holeDistanceRepository.findByCourseTeeId(teeId));
        holeDistanceRepository.flush();
        courseTeeRepository.delete(tee);
        log.info("Tee eliminado: {}", teeId);
    }

    @Transactional(readOnly = true)
    public List<CourseTeeDTO> getCourseTees(Long courseId) {
        return courseTeeRepository.findByCourseId(courseId).stream()
                .map(this::convertTeeToDTO)
                .collect(Collectors.toList());
    }

    @Transactional
    public HoleDTO addOrUpdateHole(Long courseId, HoleDTO holeDTO) {
        Course course = courseRepository.findById(courseId)
                .orElseThrow(() -> new ResourceNotFoundException("Course", "id", courseId));
        currentUserProvider.assertClubAccess(course.getId());

        Hole hole = holeRepository.findByCourseIdAndNumeroHoyo(courseId, holeDTO.getNumeroHoyo())
                .orElse(Hole.builder()
                        .course(course)
                        .numeroHoyo(holeDTO.getNumeroHoyo())
                        .build());

        hole.setPar(holeDTO.getPar());
        hole.setHandicap(holeDTO.getHandicap());

        hole = holeRepository.save(hole);

        if (holeDTO.getDistancesByTee() != null) {
            for (Map.Entry<Long, Integer> entry : holeDTO.getDistancesByTee().entrySet()) {
                Long teeId = entry.getKey();
                Integer distance = entry.getValue();

                CourseTee tee = courseTeeRepository.findById(teeId)
                        .orElseThrow(() -> new ResourceNotFoundException("CourseTee", "id", teeId));

                HoleDistance holeDistance = holeDistanceRepository
                        .findByHoleIdAndCourseTeeId(hole.getId(), teeId)
                        .orElse(HoleDistance.builder()
                                .hole(hole)
                                .courseTee(tee)
                                .build());

                holeDistance.setDistanciaYardas(distance);
                holeDistanceRepository.save(holeDistance);
            }
        }

        log.info("Hole added/updated for course {}: hole {}", courseId, holeDTO.getNumeroHoyo());
        return convertHoleToDTO(hole);
    }

    @Transactional(readOnly = true)
    public List<HoleDTO> getCourseHoles(Long courseId) {
        return holeRepository.findByCourseIdOrderByNumeroHoyoAsc(courseId).stream()
                .map(this::convertHoleToDTO)
                .collect(Collectors.toList());
    }

    private CourseDTO convertToDTO(Course course) {
        List<CourseTeeDTO> tees = course.getTees() != null ?
                course.getTees().stream().map(this::convertTeeToDTO).collect(Collectors.toList()) :
                new ArrayList<>();

        List<HoleDTO> holes = course.getHoles() != null ?
                course.getHoles().stream().map(this::convertHoleToDTO).collect(Collectors.toList()) :
                new ArrayList<>();

        return CourseDTO.builder()
                .id(course.getId())
                .nombre(course.getNombre())
                .pais(course.getPais())
                .provincia(course.getProvincia())
                .ciudad(course.getCiudad())
                .cantidadHoyos(course.getCantidadHoyos())
                .courseRating(course.getCourseRating())
                .slopeRating(course.getSlopeRating())
                .hcpSheetUrl(course.getHcpSheetUrl())
                .accountsSheetUrl(course.getAccountsSheetUrl())
                .tees(tees)
                .holes(holes)
                .build();
    }

    private CourseTeeDTO convertTeeToDTO(CourseTee tee) {
        return CourseTeeDTO.builder()
                .id(tee.getId())
                .courseId(tee.getCourse().getId())
                .nombre(tee.getNombre())
                .grupo(tee.getGrupo())
                .genero(tee.getGenero() != null ? tee.getGenero() : "M")
                .active(tee.getActive())
                .courseRatingIda(tee.getCourseRatingIda())
                .courseRatingVuelta(tee.getCourseRatingVuelta())
                .slopeRatingIda(tee.getSlopeRatingIda())
                .slopeRatingVuelta(tee.getSlopeRatingVuelta())
                .build();
    }

    private String normalizeTeeGenero(String genero) {
        if (genero == null || genero.isBlank()) {
            return "M";
        }
        String normalized = genero.trim().toUpperCase();
        if (!"M".equals(normalized) && !"F".equals(normalized)) {
            throw new BadRequestException("El género del tee debe ser M (Caballeros) o F (Damas)");
        }
        return normalized;
    }

    private HoleDTO convertHoleToDTO(Hole hole) {
        Map<Long, Integer> distancesByTee = new HashMap<>();
        if (hole.getDistances() != null) {
            for (HoleDistance distance : hole.getDistances()) {
                distancesByTee.put(distance.getCourseTee().getId(), distance.getDistanciaYardas());
            }
        }

        return HoleDTO.builder()
                .id(hole.getId())
                .numeroHoyo(hole.getNumeroHoyo())
                .par(hole.getPar())
                .handicap(hole.getHandicap())
                .distancesByTee(distancesByTee)
                .build();
    }
}

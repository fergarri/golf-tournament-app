package com.golf.tournament.repository;

import com.golf.tournament.dto.course.CourseCatalogDTO;
import com.golf.tournament.model.Course;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CourseRepository extends JpaRepository<Course, Long> {
    
    @Query("SELECT c FROM Course c WHERE " +
           "LOWER(c.nombre) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           "LOWER(c.ciudad) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           "LOWER(c.provincia) LIKE LOWER(CONCAT('%', :search, '%'))")
    List<Course> searchCourses(@Param("search") String search);
    
    List<Course> findByPais(String pais);

    Optional<Course> findByNombreIgnoreCase(String nombre);

    @Query("SELECT c FROM Course c WHERE c.hcpSheetUrl IS NOT NULL AND c.hcpSheetUrl <> ''")
    List<Course> findWithHcpSheetUrl();

    @Query("SELECT new com.golf.tournament.dto.course.CourseCatalogDTO(c.id, c.nombre) " +
           "FROM Course c ORDER BY LOWER(c.nombre)")
    List<CourseCatalogDTO> findCatalog();
}

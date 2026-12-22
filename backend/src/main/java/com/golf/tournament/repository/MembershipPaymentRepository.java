package com.golf.tournament.repository;

import com.golf.tournament.model.MembershipPayment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface MembershipPaymentRepository extends JpaRepository<MembershipPayment, Long> {

    @Query("SELECT p FROM MembershipPayment p JOIN FETCH p.player " +
           "WHERE p.course.id = :courseId AND p.feeYear = :year AND p.deletedAt IS NULL")
    List<MembershipPayment> findActiveByCourseAndYear(@Param("courseId") Long courseId, @Param("year") Integer year);

    Optional<MembershipPayment> findByPlayerIdAndCourseIdAndFeeYearAndFeeMonthAndDeletedAtIsNull(
            Long playerId, Long courseId, Integer feeYear, Integer feeMonth);

    @Query("SELECT p FROM MembershipPayment p " +
           "WHERE p.player.id = :playerId AND p.course.id = :courseId " +
           "AND p.feeYear = :year AND p.deletedAt IS NULL")
    List<MembershipPayment> findActiveByPlayerAndCourseAndYear(
            @Param("playerId") Long playerId,
            @Param("courseId") Long courseId,
            @Param("year") Integer year);

    Optional<MembershipPayment> findByIdAndDeletedAtIsNull(Long id);
}

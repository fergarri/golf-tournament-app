package com.golf.tournament.dto.account;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class MembershipPaymentDTO {

    private Long id;
    private Long playerId;
    private Integer year;
    private Integer month;
    private BigDecimal amount;
    private LocalDate paymentDate;
    private String detail;
}

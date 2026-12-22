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
public class AccountImportItemDTO {

    private String matricula;
    private String nombre;
    private String apellido;
    private Integer month;
    private Integer year;
    private BigDecimal amount;
    private LocalDate paymentDate;
    private String matchType;
}

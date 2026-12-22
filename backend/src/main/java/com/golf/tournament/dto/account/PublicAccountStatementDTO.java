package com.golf.tournament.dto.account;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.util.List;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PublicAccountStatementDTO {

    private Integer year;
    private String matricula;
    private String nombre;
    private String apellido;
    private Long courseId;
    private String courseName;
    private List<PublicAccountPaymentDTO> payments;
}

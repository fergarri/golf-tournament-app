package com.golf.tournament.dto.account;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AccountPlayerDTO {

    private Long id;
    private String matricula;
    private String nombre;
    private String apellido;
}

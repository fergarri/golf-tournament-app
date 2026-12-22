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
public class AccountStatementDTO {

    private Integer year;
    private Long courseId;
    private List<AccountPlayerDTO> players;
    private List<MembershipPaymentDTO> payments;
}

package com.golf.tournament.controller;

import com.golf.tournament.dto.account.PublicAccountStatementDTO;
import com.golf.tournament.service.AccountService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/public/accounts")
@RequiredArgsConstructor
public class PublicAccountController {

    private final AccountService accountService;

    @GetMapping
    public ResponseEntity<PublicAccountStatementDTO> getPublicStatement(
            @RequestParam String matricula,
            @RequestParam Integer year) {
        return ResponseEntity.ok(accountService.getPublicStatement(matricula, year));
    }
}

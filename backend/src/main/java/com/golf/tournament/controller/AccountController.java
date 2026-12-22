package com.golf.tournament.controller;

import com.golf.tournament.dto.account.AccountImportResponse;
import com.golf.tournament.dto.account.AccountStatementDTO;
import com.golf.tournament.dto.account.MembershipPaymentDTO;
import com.golf.tournament.dto.account.SaveMembershipPaymentRequest;
import com.golf.tournament.dto.account.UpdateMembershipPaymentRequest;
import com.golf.tournament.exception.BadRequestException;
import com.golf.tournament.service.AccountService;
import com.golf.tournament.service.AccountSheetUpdateService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@RequestMapping("/accounts")
@RequiredArgsConstructor
@PreAuthorize("hasAnyAuthority('TOTAL', 'CLUB_USERS')")
public class AccountController {

    private final AccountService accountService;
    private final AccountSheetUpdateService accountSheetUpdateService;

    @GetMapping
    public ResponseEntity<AccountStatementDTO> getStatement(
            @RequestParam Integer year,
            @RequestParam(required = false) Long courseId) {
        return ResponseEntity.ok(accountService.getStatement(year, courseId));
    }

    @PostMapping("/payments")
    public ResponseEntity<MembershipPaymentDTO> createPayment(
            @Valid @RequestBody SaveMembershipPaymentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(accountService.createPayment(request));
    }

    @PutMapping("/payments/{id}")
    public ResponseEntity<MembershipPaymentDTO> updatePayment(
            @PathVariable Long id,
            @Valid @RequestBody UpdateMembershipPaymentRequest request) {
        return ResponseEntity.ok(accountService.updatePayment(id, request));
    }

    @DeleteMapping("/payments/{id}")
    public ResponseEntity<Void> cancelPayment(@PathVariable Long id) {
        accountService.cancelPayment(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/import")
    public ResponseEntity<AccountImportResponse> importPayments(
            @RequestParam("file") MultipartFile file,
            @RequestParam(required = false) Long courseId) {
        if (file.isEmpty()) {
            throw new BadRequestException("El archivo está vacío");
        }
        String filename = file.getOriginalFilename();
        if (filename == null || !filename.endsWith(".xlsx")) {
            throw new BadRequestException("El archivo debe ser formato .xlsx");
        }
        return ResponseEntity.ok(accountService.importFromFile(file, courseId));
    }

    @PostMapping("/import/from-sheet")
    public ResponseEntity<AccountImportResponse> importFromSheet(
            @RequestParam(required = false) Long courseId) {
        return ResponseEntity.ok(accountSheetUpdateService.updateFromSheet(courseId));
    }
}

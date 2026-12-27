package com.golf.tournament.service;

import com.golf.tournament.config.CustomUserDetails;
import com.golf.tournament.dto.player.PlayerDTO;
import com.golf.tournament.dto.scorecard.UpdateScoreRequest;
import com.golf.tournament.dto.scorecard.UpdateScorecardRequest;
import com.golf.tournament.exception.UnauthorizedException;
import com.golf.tournament.model.*;
import com.golf.tournament.repository.*;
import com.golf.tournament.security.CurrentUserProvider;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.Spy;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ScorecardServiceClosedCardTest {

    private static final Long CARD_ID = 1L;
    private static final Long HOLE_ID = 5L;
    private static final Long CLUB_ID = 10L;

    @Mock private ScorecardRepository scorecardRepository;
    @Mock private TournamentRepository tournamentRepository;
    @Mock private PlayerRepository playerRepository;
    @Mock private HoleRepository holeRepository;
    @Mock private CourseTeeRepository courseTeeRepository;
    @Mock private HoleScoreRepository holeScoreRepository;
    @Mock private TournamentInscriptionRepository inscriptionRepository;
    @Mock private TournamentCategoryRepository categoryRepository;
    @Mock private HandicapConversionRepository handicapConversionRepository;
    @Mock private ScorecardEventService scorecardEventService;
    @Mock private UnderParDiscountService underParDiscountService;
    @Mock private TournamentAdminRepository tournamentAdminRepository;
    @Mock private TournamentAdminPlayoffBracketRepository playoffBracketRepository;
    @Spy private CurrentUserProvider currentUserProvider = new CurrentUserProvider();

    @InjectMocks private ScorecardService service;

    @AfterEach
    void logout() {
        SecurityContextHolder.clearContext();
    }

    @ParameterizedTest
    @EnumSource(value = ScorecardStatus.class, names = {"DELIVERED", "CANCELLED", "DISQUALIFIED", "INACTIVE"})
    void anonymousCannotModifyClosedCard(ScorecardStatus status) {
        givenCard(status);

        assertThrows(UnauthorizedException.class, () -> service.updateScore(CARD_ID, scoreRequest()));
        assertThrows(UnauthorizedException.class,
                () -> service.updateScorecard(CARD_ID, new UpdateScorecardRequest()));
        assertThrows(UnauthorizedException.class, () -> service.deliverScorecard(CARD_ID));
        assertThrows(UnauthorizedException.class, () -> service.cancelScorecard(CARD_ID));
        assertThrows(UnauthorizedException.class, () -> service.assignMarker(CARD_ID, 2L));
        assertThrows(UnauthorizedException.class, () -> service.clearMarker(CARD_ID));
        verify(holeScoreRepository, never()).save(any());
        verify(scorecardRepository, never()).save(any());
    }

    @Test
    void anonymousCanKeepLoadingCardInProgress() {
        givenCard(ScorecardStatus.IN_PROGRESS);
        givenHole();

        service.updateScore(CARD_ID, scoreRequest());

        verify(holeScoreRepository).save(any());
    }

    @Test
    void clubUserCanCorrectDeliveredCard() {
        givenCard(ScorecardStatus.DELIVERED);
        givenHole();
        login(Role.USER, CLUB_ID);

        service.updateScore(CARD_ID, scoreRequest());

        verify(holeScoreRepository).save(any());
    }

    @Test
    void userFromAnotherClubCannotCorrectDeliveredCard() {
        givenCard(ScorecardStatus.DELIVERED);
        login(Role.ADMIN_CLUB, 99L);

        assertThrows(AccessDeniedException.class, () -> service.updateScore(CARD_ID, scoreRequest()));
        verify(holeScoreRepository, never()).save(any());
    }

    @Test
    void publicPlayerDataHasNoPersonalInformation() {
        PlayerDTO dto = PlayerService.convertToPublicDTO(Player.builder()
                .id(7L).nombre("Ana").apellido("Test").matricula("123").sexo("F")
                .dni("1").cuit("2").email("a@example.com").telefono("3")
                .fechaNacimiento(LocalDate.of(1990, 1, 1)).build());

        assertEquals(7L, dto.getId());
        assertEquals("F", dto.getSexo());
        assertNull(dto.getDni());
        assertNull(dto.getCuit());
        assertNull(dto.getEmail());
        assertNull(dto.getTelefono());
        assertNull(dto.getFechaNacimiento());
    }

    private void givenCard(ScorecardStatus status) {
        Tournament tournament = Tournament.builder().id(3L)
                .course(Course.builder().id(CLUB_ID).build()).build();
        when(scorecardRepository.findById(CARD_ID)).thenReturn(Optional.of(Scorecard.builder()
                .id(CARD_ID).tournament(tournament).player(Player.builder().id(7L).build())
                .status(status).build()));
    }

    private void givenHole() {
        when(holeRepository.findById(HOLE_ID)).thenReturn(Optional.of(Hole.builder().id(HOLE_ID).build()));
    }

    private UpdateScoreRequest scoreRequest() {
        UpdateScoreRequest request = new UpdateScoreRequest();
        request.setHoleId(HOLE_ID);
        request.setGolpes(4);
        request.setTipo("PROPIO");
        return request;
    }

    private void login(Role role, Long courseId) {
        CustomUserDetails user = new CustomUserDetails("u", "", List.of(), 1L, role, courseId, null);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(user, null, List.of()));
    }
}

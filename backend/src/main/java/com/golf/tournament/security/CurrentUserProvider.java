package com.golf.tournament.security;

import com.golf.tournament.config.CustomUserDetails;
import com.golf.tournament.exception.BadRequestException;
import com.golf.tournament.exception.UnauthorizedException;
import com.golf.tournament.model.Role;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/**
 * Punto único para conocer el usuario autenticado actual y validar el acceso a
 * los datos de su club. Los superadmins (rol ADMIN) no tienen club asignado y
 * ven/administran todos los clubes; el resto de los usuarios queda acotado a
 * su propio club (courseId).
 */
@Component
public class CurrentUserProvider {

    public CustomUserDetails getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserDetails)) {
            return null;
        }
        return (CustomUserDetails) authentication.getPrincipal();
    }

    public boolean isSuperAdmin() {
        CustomUserDetails user = getCurrentUser();
        return user != null && user.isSuperAdmin();
    }

    public Long getCurrentUserId() {
        CustomUserDetails user = getCurrentUser();
        if (user == null || user.getUserId() == null) {
            throw new UnauthorizedException("No autenticado");
        }
        return user.getUserId();
    }

    public Long getCurrentCourseId() {
        CustomUserDetails user = getCurrentUser();
        return user != null ? user.getCourseId() : null;
    }

    public Role getCurrentRole() {
        CustomUserDetails user = getCurrentUser();
        return user != null ? user.getRole() : null;
    }

    /**
     * Valida que el recurso identificado por courseId pertenezca al club del usuario actual.
     * Los superadmins tienen acceso a cualquier club.
     */
    public void assertClubAccess(Long courseId) {
        if (isSuperAdmin()) {
            return;
        }
        Long currentCourseId = getCurrentCourseId();
        if (currentCourseId == null || courseId == null || !currentCourseId.equals(courseId)) {
            throw new AccessDeniedException("No tiene permisos para acceder a los datos de otro club");
        }
    }

    /**
     * Los usuarios con rol USER pueden crear y editar players, torneos, torneos
     * administrativos, campo, tees y hoyos, pero no eliminarlos. ADMIN y ADMIN_CLUB
     * sí pueden eliminar estos recursos.
     */
    public void assertCanDelete() {
        if (getCurrentRole() == Role.USER) {
            throw new AccessDeniedException("Su rol no tiene permisos para eliminar este recurso");
        }
    }

    /** Cuentas y links de planillas: solo superadmin y ADMIN_CLUB. */
    public void assertCanManageAccounts() {
        Role role = getCurrentRole();
        if (role != Role.ADMIN && role != Role.ADMIN_CLUB) {
            throw new AccessDeniedException("Su rol no tiene permisos para gestionar cuentas");
        }
    }

    /**
     * Club sobre el que se opera en Cuentas. El superadmin debe indicar el club;
     * ADMIN_CLUB queda acotado al suyo.
     */
    public Long resolveAccountsCourseId(Long requestedCourseId) {
        assertCanManageAccounts();
        if (isSuperAdmin()) {
            if (requestedCourseId == null) {
                throw new BadRequestException("Debe seleccionar un club");
            }
            return requestedCourseId;
        }
        Long currentCourseId = getCurrentCourseId();
        if (currentCourseId == null) {
            throw new BadRequestException("Debe ingresar con un usuario con club asignado");
        }
        return currentCourseId;
    }
}

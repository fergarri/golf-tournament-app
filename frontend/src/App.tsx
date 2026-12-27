import { Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './hooks/useAuth'
import { ReactNode } from 'react'
import LoginPage from './pages/LoginPage'
import HomePage from './pages/HomePage'
import DashboardPage from './pages/DashboardPage'
import TournamentsPage from './pages/TournamentsPage'
import PlayersPage from './pages/PlayersPage'
import CoursesPage from './pages/CoursesPage'
import CourseAdministrationPage from './pages/CourseAdministrationPage'
import UsersPage from './pages/UsersPage'
import TournamentLeaderboardPage from './pages/TournamentLeaderboardPage'
import TournamentAccessPage from './pages/TournamentAccessPage'
import TournamentScorecardPage from './pages/TournamentScorecardPage'
import PublicInscriptionPage from './pages/PublicInscriptionPage'
import PublicLeaderboardPage from './pages/PublicLeaderboardPage'
import FrutalesLeaderboardPage from './pages/FrutalesLeaderboardPage'
import PublicFrutalesLeaderboardPage from './pages/PublicFrutalesLeaderboardPage'
import ScorecardPage from './pages/ScorecardPage'
import LeaderboardPage from './pages/LeaderboardPage'
import AdministrationPage from './pages/AdministrationPage'
import AccountsPage from './pages/AccountsPage'
import PublicAccountPage from './pages/PublicAccountPage'
import TournamentAdminDetailPage from './pages/TournamentAdminDetailPage'
import TournamentAdminStagesPage from './pages/TournamentAdminStagesPage'
import TournamentAdminStageBoardPage from './pages/TournamentAdminStageBoardPage'
import TournamentAdminPlayoffResultsPage from './pages/TournamentAdminPlayoffResultsPage'
import TournamentAdminBracketsPage from './pages/TournamentAdminBracketsPage'
import PublicTournamentAdminStageBoardPage from './pages/PublicTournamentAdminStageBoardPage'
import PublicTournamentAdminPlayoffResultsPage from './pages/PublicTournamentAdminPlayoffResultsPage'
import PublicTournamentAdminBracketsPage from './pages/PublicTournamentAdminBracketsPage'
import PlayoffMatchAccessPage from './pages/PlayoffMatchAccessPage'
import PlayoffMatchScorecardPage from './pages/PlayoffMatchScorecardPage'
import TournamentTeeSheetPage from './pages/TournamentTeeSheetPage'
import PublicTeeSheetPage from './pages/PublicTeeSheetPage'
import ProtectedRoute from './components/ProtectedRoute'
import PermissionRoute from './components/PermissionRoute'
import Layout from './components/Layout'
import PublicLayout from './components/PublicLayout'
import ProfilePage from './pages/ProfilePage'

const AccountsRoute = ({ children }: { children: ReactNode }) => {
  const { canManageAccounts } = useAuth();
  if (!canManageAccounts) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
};

function App() {
  return (
    <AuthProvider>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/" element={<HomePage />} />

        {/* Protected routes MUST come before public routes to avoid conflicts */}
        <Route element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="/tournaments" element={<PermissionRoute permission="GAMES"><TournamentsPage /></PermissionRoute>} />
          <Route path="/tournaments/:id/leaderboard" element={<PermissionRoute permission="GAMES"><TournamentLeaderboardPage /></PermissionRoute>} />
          <Route path="/tournaments/:id/tee-sheet" element={<PermissionRoute permission="GAMES"><TournamentTeeSheetPage /></PermissionRoute>} />
          <Route path="/tournaments/:id/frutales-leaderboard" element={<PermissionRoute permission="GAMES"><FrutalesLeaderboardPage /></PermissionRoute>} />
          <Route path="/players" element={<PermissionRoute permission="GAMES"><PlayersPage /></PermissionRoute>} />
          <Route path="/courses" element={<PermissionRoute permission="GAMES"><CoursesPage /></PermissionRoute>} />
          <Route path="/courses/:id" element={<PermissionRoute permission="GAMES"><CourseAdministrationPage /></PermissionRoute>} />
          <Route path="/users" element={<PermissionRoute permission="CLUB_USERS"><UsersPage /></PermissionRoute>} />
          <Route path="/administration" element={<PermissionRoute permission="ADMINISTRATION"><AdministrationPage /></PermissionRoute>} />
          <Route path="/accounts" element={<AccountsRoute><AccountsPage /></AccountsRoute>} />
          <Route path="/administration/:id" element={<PermissionRoute permission="ADMINISTRATION"><TournamentAdminDetailPage /></PermissionRoute>} />
          <Route path="/administration/:id/stages" element={<PermissionRoute permission="ADMINISTRATION"><TournamentAdminStagesPage /></PermissionRoute>} />
          <Route path="/administration/:id/stages/:stageId" element={<PermissionRoute permission="ADMINISTRATION"><TournamentAdminStageBoardPage /></PermissionRoute>} />
          <Route path="/administration/:id/stages/playoff-results" element={<PermissionRoute permission="ADMINISTRATION"><TournamentAdminPlayoffResultsPage /></PermissionRoute>} />
          <Route path="/administration/:id/stages/playoff-brackets" element={<PermissionRoute permission="ADMINISTRATION"><TournamentAdminBracketsPage /></PermissionRoute>} />
        </Route>

        {/* Public routes come after protected routes */}
        <Route element={<PublicLayout />}>
          <Route path="/inscribe/:codigo" element={<PublicInscriptionPage />} />
          <Route path="/play/:codigo" element={<TournamentAccessPage />} />
          <Route path="/tournaments/:codigo/leaderboard" element={<LeaderboardPage />} />
          <Route path="/results/:codigo" element={<PublicLeaderboardPage />} />
          <Route path="/frutales-results/:codigo" element={<PublicFrutalesLeaderboardPage />} />
          <Route path="/stage-results/:tournamentAdminId/:stageId" element={<PublicTournamentAdminStageBoardPage />} />
          <Route path="/playoff-results/:tournamentAdminId" element={<PublicTournamentAdminPlayoffResultsPage />} />
          <Route path="/playoff-brackets/:tournamentAdminId" element={<PublicTournamentAdminBracketsPage />} />
          <Route path="/playoff-match/:code" element={<PlayoffMatchAccessPage />} />
          <Route path="/salidas/:codigo" element={<PublicTeeSheetPage />} />
          <Route path="/estado-de-cuenta" element={<PublicAccountPage />} />
        </Route>
        {/* Las tarjetas ocupan toda la pantalla: tienen su propio encabezado y barra */}
        <Route path="/play/:codigo/scorecard" element={<TournamentScorecardPage />} />
        <Route path="/tournaments/:codigo/scorecard" element={<ScorecardPage />} />
        <Route path="/playoff-match/:code/:matchId/scorecard" element={<PlayoffMatchScorecardPage />} />
      </Routes>
    </AuthProvider>
  )
}

export default App

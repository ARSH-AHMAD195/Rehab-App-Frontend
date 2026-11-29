import { useState } from 'react';
import { createBrowserRouter, Navigate, Outlet, redirect, RouterProvider, ScrollRestoration, useNavigation, type RouteObject } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './components/ui/toast';
import { PageLoader } from './components/ui';
import { RouteError } from './components/RouteError';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { DashboardLayout } from './layouts/DashboardLayout';
import { OfflineBanner, PwaPrompts } from './components/pwa/PwaPrompts';
import { FOOD_ADMIN } from './lib/features';
import { queryClient } from './lib/queryClient';
import type { Role } from './types/api';

// Each page is its own chunk: patients never download admin screens or charting code they don't use.
// While a chunk loads the current page stays visible (with a progress bar) instead of a blank spinner.
const page = <M extends Record<string, unknown>>(load: () => Promise<M>, name: keyof M): Pick<RouteObject, 'lazy'> => ({
  lazy: () => load().then((m) => ({ Component: m[name] as React.ComponentType })),
});

const roleArea = (role: Role, children: RouteObject[]): RouteObject => ({
  path: `/${role}`,
  element: (
    <ProtectedRoute allowedRoles={[role]}>
      <DashboardLayout />
    </ProtectedRoute>
  ),
  children: [{ index: true, element: <Navigate to="dashboard" replace /> }, ...children],
});

const RootLayout = () => {
  const navigation = useNavigation();
  return (
    <>
      <OfflineBanner />
      {navigation.state === 'loading' && (
        <div className="fixed inset-x-0 top-0 z-[70] h-1 animate-pulse bg-teal-600" role="progressbar" aria-label="Loading page" />
      )}
      <Outlet />
      <PwaPrompts />
      <ScrollRestoration />
    </>
  );
};

const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    hydrateFallbackElement: <PageLoader />,
    children: [
      // Phones skip the marketing page and go straight to sign-in (which sends signed-in users home)
      { path: '/', loader: () => (window.matchMedia?.('(max-width: 767px)').matches ? redirect('/login') : null), ...page(() => import('./pages/LandingPage'), 'LandingPage') },
      { path: '/login', ...page(() => import('./pages/LoginPage'), 'LoginPage') },
      { path: '/forgot-password', ...page(() => import('./pages/ForgotPasswordPage'), 'ForgotPasswordPage') },
      roleArea('patient', [
        { path: 'dashboard', ...page(() => import('./pages/patient/PatientDashboard'), 'PatientDashboard') },
        { path: 'exercises', ...page(() => import('./pages/patient/PatientExercisesPage'), 'PatientExercisesPage') },
        { path: 'health-tracker', ...page(() => import('./pages/patient/PatientHealthTrackerPage'), 'PatientHealthTrackerPage') },
        { path: 'diet', ...page(() => import('./pages/patient/PatientDietPage'), 'PatientDietPage') },
        { path: 'test-results', ...page(() => import('./pages/patient/PatientTestResultsPage'), 'PatientTestResultsPage') },
        { path: 'profile', ...page(() => import('./pages/patient/PatientProfilePage'), 'PatientProfilePage') },
      ]),
      roleArea('doctor', [
        { path: 'dashboard', ...page(() => import('./pages/doctor/DoctorDashboard'), 'DoctorDashboard') },
        { path: 'patients', ...page(() => import('./pages/doctor/DoctorPatientsPage'), 'DoctorPatientsPage') },
        { path: 'patient/:id', ...page(() => import('./pages/doctor/DoctorPatientDetailPage'), 'DoctorPatientDetailPage') },
        { path: 'patient/:id/diet-plan', ...page(() => import('./pages/doctor/DoctorDietPlanPage'), 'DoctorDietPlanPage') },
        { path: 'patient/:id/reports/nutrition', ...page(() => import('./pages/doctor/DoctorReportPages'), 'DoctorNutritionReportPage') },
        { path: 'patient/:id/reports/investigations', ...page(() => import('./pages/doctor/DoctorReportPages'), 'DoctorInvestigationReportPage') },
        { path: 'onboard-patient', ...page(() => import('./pages/doctor/DoctorOnboardPatientPage'), 'DoctorOnboardPatientPage') },
        { path: 'exercises', ...page(() => import('./pages/doctor/DoctorExercisesPage'), 'DoctorExercisesPage') },
        { path: 'login-requests', ...page(() => import('./pages/doctor/DoctorLoginRequestsPage'), 'DoctorLoginRequestsPage') },
      ]),
      roleArea('admin', [
        { path: 'dashboard', ...page(() => import('./pages/admin/AdminDashboard'), 'AdminDashboard') },
        { path: 'patients', ...page(() => import('./pages/admin/AdminPatientsPage'), 'AdminPatientsPage') },
        { path: 'doctors', ...page(() => import('./pages/admin/AdminDoctorsPage'), 'AdminDoctorsPage') },
        { path: 'exercises', ...page(() => import('./pages/admin/AdminExercisesPage'), 'AdminExercisesPage') },
        { path: 'clinical-limits', ...page(() => import('./pages/admin/AdminClinicalLimitsPage'), 'AdminClinicalLimitsPage') },
        ...(FOOD_ADMIN ? [{ path: 'food-values', ...page(() => import('./pages/admin/AdminFoodValuesPage'), 'AdminFoodValuesPage') }] : []),
      ]),
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
];

export default function App() {
  // Created on mount (not at import) so it starts from the current URL, which tests rely on.
  const [router] = useState(() => createBrowserRouter(routes));

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AuthProvider>
          <RouterProvider router={router} />
        </AuthProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

import { lazy } from 'react';

// Pages are organised by FEATURE, never by role (role-neutral architecture).
// #432: every page is its own lazily loaded chunk, so the first load and each
// deploy download only the pages a person opens. AppLayout's <Suspense> shows a
// spinner inside the shell while a page chunk loads.
export const DashboardPage = lazy(() => import('../pages/dashboard/DashboardPage'));
export const TasksPage = lazy(() => import('../pages/tasks/TasksPage'));
export const MyTasksPage = lazy(() => import('../pages/tasks/MyTasksPage'));
export const TaskDetail = lazy(() => import('../pages/tasks/TaskDetailPage'));
export const UsersPage = lazy(() => import('../pages/users/UsersPage'));
export const ClientsPage = lazy(() => import('../pages/clients/ClientsPage'));
export const ClientDetailPage = lazy(() => import('../pages/clients/ClientDetailPage'));
export const MattersBoardPage = lazy(() => import('../pages/tasks/MattersBoardPage'));
export const ApiKeysPage = lazy(() => import('../pages/settings/ApiKeysPage'));
export const WebhooksPage = lazy(() => import('../pages/settings/WebhooksPage'));
export const UserFormPage = lazy(() => import('../pages/users/UserFormPage'));
export const Services = lazy(() => import('../pages/services/ServicesPage'));
export const ServiceDetail = lazy(() => import('../pages/services/ServiceDetailPage'));
export const WorkflowEditorPage = lazy(() => import('../pages/workflow/WorkflowEditorPage'));
export const ProfilePage = lazy(() => import('../pages/profile/ProfilePage'));
export const DeleteAccountPage = lazy(() => import('../pages/account/DeleteAccountPage'));
export const OrdersPage = lazy(() => import('../pages/orders/OrdersPage'));
export const EmailTemplatesPage = lazy(() => import('../pages/settings/EmailTemplatesPage'));
export const StatutoryCalendarPage = lazy(() => import('../pages/settings/StatutoryCalendarPage'));
export const NotificationsPage = lazy(() => import('../pages/notifications/NotificationsPage'));

// Reports
export const ReportsPage = lazy(() => import('../pages/reports/ReportsPage'));
export const AllTasksReport = lazy(() => import('../pages/reports/AllTasksReport'));
export const CompletedTasksReport = lazy(() => import('../pages/reports/CompletedTasksReport'));
export const PendingTasksReport = lazy(() => import('../pages/reports/PendingTasksReport'));
export const SlaReport = lazy(() => import('../pages/reports/SlaReport'));
export const PaymentOverridesReport = lazy(() => import('../pages/reports/PaymentOverridesReport'));
export const ProfessionalMappingReport = lazy(() => import('../pages/reports/ProfessionalMappingReport'));
export const UnassignedTasksReport = lazy(() => import('../pages/reports/UnassignedTasksReport'));
export const MasterSheetReport = lazy(() => import('../pages/reports/MasterSheetReport'));
export const RevenueReportPage = lazy(() => import('../pages/reports/RevenueReport'));
export const TeamPerformanceReport = lazy(() => import('../pages/reports/TeamPerformanceReport'));
export const StorageReportPage = lazy(() => import('../pages/reports/StorageReport'));
export const ClientGroupFeeReport = lazy(() => import('../pages/reports/ClientGroupFeeReport'));
export const ClientDatabasePage = lazy(() => import('../pages/reports/ClientDatabasePage'));
export const ContactLeadsReport = lazy(() => import('../pages/reports/ContactLeadsReport'));
export const MarketingReportsPage = lazy(() => import('../pages/reports/MarketingReportsPage'));
export const TrademarkReportsPage = lazy(() => import('../pages/reports/TrademarkReportsPage'));
export const GstReturnFilingPage = lazy(() => import('../pages/reports/GstReturnFilingPage'));
export const WorksheetsPage = lazy(() => import('../pages/worksheets/WorksheetsPage'));
export const ReportingAccessPage = lazy(() => import('../pages/settings/ReportingAccessPage'));
export const WebsitePricesPage = lazy(() => import('../pages/settings/WebsitePricesPage'));
export const WebsiteOrdersPage = lazy(() => import('../pages/website-orders/WebsiteOrdersPage'));
export const CouponsPage = lazy(() => import('../pages/coupons/CouponsPage'));
export const CouponFormPage = lazy(() => import('../pages/coupons/CouponFormPage'));
export const CouponReport = lazy(() => import('../pages/reports/CouponReport'));

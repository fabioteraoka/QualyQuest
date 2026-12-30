# Revisão visual de todas as telas — limpeza (2026-12-30)

Pedido do Fabio: telas poluídas. Revisadas as 68 telas (*View.tsx)
+ shell (App/Sidebar/Header) + design-system.

## O que poluía (contagem no código)
- 1.369 cantos muito arredondados (rounded-xl/2xl), 153 sombras grandes
  (lg/xl/2xl), 31 gradientes, 115 backdrop-blur, 30 animate-pulse/ping,
  289 tracking largo, títulos até text-5xl, respiros space-y-6/8 e p-6/8.
- Cor de status (verde/âmbar/vermelho) NÃO é poluição: é semáforo, fica.

## Limpeza aplicada (src/index.css, só @media screen)
Raios 8–10px, sombra discreta, gradiente chapado (claro/navy), sem
pulso/blur/escala no hover, tracking curto, título máximo 1.5rem,
respiro menor, borda 2px→1px. Shell: padding do main menor.
Função, dado, permissão e menu: nada mudou. Impressão e padrão dos
relatórios (roster, controle de publicações F 001-02-1, oficial):
intactos — a camada é só tela; @media print não foi tocado.
AI Studio preservado (metadata/firebase-applet/DISABLE_HMR/server.ts).

## Telas revisadas (linhas | marcadores de poluição antes)
| Tela | Linhas | Marcadores |
|---|---:|---:|
| src/components/AlertsCenterView.tsx | 422 | 3 |
| src/components/AuditFindingsView.tsx | 1621 | 7 |
| src/components/AuditLessonsLearnedView.tsx | 513 | 4 |
| src/components/AuditPreparationCenterView.tsx | 2813 | 0 |
| src/components/AuditsDashboardView.tsx | 293 | 0 |
| src/components/AuditsManagementView.tsx | 1305 | 13 |
| src/components/CentralAdministrationView.tsx | 2156 | 29 |
| src/components/ClientAuditsManagementView.tsx | 1178 | 3 |
| src/components/ClientFleetDocumentControlView.tsx | 3103 | 41 |
| src/components/CompetenciesDashboardView.tsx | 762 | 13 |
| src/components/DashboardView.tsx | 437 | 0 |
| src/components/DocumentControlCenterView.tsx | 6320 | 37 |
| src/components/DocumentDuplicityAuditView.tsx | 1436 | 19 |
| src/components/DocumentExtractorView.tsx | 726 | 8 |
| src/components/ExpirationsGapsCenterView.tsx | 904 | 1 |
| src/components/FerramentasMetrologiaView.tsx | 2364 | 16 |
| src/components/FleetCompetencyMatrixView.tsx | 767 | 4 |
| src/components/IncidenceAnalyticsView.tsx | 307 | 5 |
| src/components/InteractiveTourView.tsx | 677 | 1 |
| src/components/KnowledgeBaseView.tsx | 619 | 3 |
| src/components/ManualsRepositoryView.tsx | 1959 | 22 |
| src/components/NCFormView.tsx | 3306 | 9 |
| src/components/NewOrganizationOnboardingView.tsx | 700 | 0 |
| src/components/NoTenantAssignedView.tsx | 95 | 2 |
| src/components/OfficialReportView.tsx | 593 | 7 |
| src/components/OperationalBasesView.tsx | 790 | 6 |
| src/components/OrganizationSettingsView.tsx | 722 | 0 |
| src/components/PersonsCompetenciesView.tsx | 4236 | 18 |
| src/components/QualityPresentationGeneratorView.tsx | 1237 | 3 |
| src/components/RNCComparisonView.tsx | 1172 | 0 |
| src/components/ReportListView.tsx | 1020 | 7 |
| src/components/SGQHealthView.tsx | 457 | 0 |
| src/components/SmartAuditView.tsx | 1493 | 15 |
| src/components/SmartImportMigrationView.tsx | 4106 | 17 |
| src/components/SystemArchitectureView.tsx | 972 | 0 |
| src/components/SystemDesignerOfficialView.tsx | 653 | 14 |
| src/components/TechnicalDiagnosticsCenterView.tsx | 297 | 0 |
| src/components/TrainingsQualificationsView.tsx | 2564 | 11 |
| src/components/UserBlockedOrInactiveView.tsx | 70 | 5 |
| src/components/UserDeactivatedView.tsx | 65 | 2 |
| src/components/UserManualView.tsx | 2390 | 0 |
| src/components/UserPendingOrganizationView.tsx | 341 | 4 |
| src/components/ValidationQueueView.tsx | 442 | 3 |
| src/components/VisionAndRoadmapView.tsx | 1166 | 1 |
| src/components/smart-audit/AuditRequirementsListView.tsx | 614 | 1 |
| src/components/smart-audit/PreAuditWorkspaceView.tsx | 998 | 9 |
| src/components/smart-audit/SmartAuditHistoryView.tsx | 382 | 4 |
| src/components/smart-audit/SmartAuditImportView.tsx | 1165 | 5 |
| src/components/smart-audit/SmartAuditInternalLessonsView.tsx | 160 | 3 |
| src/components/smart-audit/SmartAuditPreparationView.tsx | 571 | 6 |
| src/rooster/views/AuditoriaView.tsx | 112 | 0 |
| src/rooster/views/BasesView.tsx | 1176 | 3 |
| src/rooster/views/CatalogoView.tsx | 522 | 1 |
| src/rooster/views/ConferenciaView.tsx | 341 | 0 |
| src/rooster/views/ConfiguracoesView.tsx | 666 | 3 |
| src/rooster/views/DashboardView.tsx | 1101 | 1 |
| src/rooster/views/DesignacoesView.tsx | 436 | 3 |
| src/rooster/views/FichaMecanicoView.tsx | 1281 | 4 |
| src/rooster/views/ImportarExportarView.tsx | 649 | 0 |
| src/rooster/views/LicencasView.tsx | 574 | 1 |
| src/rooster/views/ListaDesignacaoView.tsx | 1165 | 3 |
| src/rooster/views/ManualAjudaView.tsx | 805 | 18 |
| src/rooster/views/MatrizesView.tsx | 413 | 0 |
| src/rooster/views/MotoresView.tsx | 242 | 1 |
| src/rooster/views/PessoasView.tsx | 831 | 2 |
| src/rooster/views/ProximosVencimentosView.tsx | 378 | 0 |
| src/rooster/views/RelatorioRosterView.tsx | 471 | 0 |
| src/rooster/views/TreinamentosView.tsx | 874 | 3 |

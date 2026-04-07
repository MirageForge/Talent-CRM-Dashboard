# Talent CRM Dashboard

Un panel colaborativo (*Dashboard*) de Atracción de Talento y CRM diseñado para la gestión de candidatos, automatización de flujos y generación de reportes clave (KPIs). Ideal para equipos de Recursos Humanos (RH) que requieren un sistema ágil y seguro dentro o fuera de WordPress.

## ✨ Características Principales

- 📊 **Dashboard y KPIs en Tiempo Real:** Visualiza rápidamente el embudo de contratación, promedios de tiempo por etapas y actividad reciente.
- 📋 **Tablero Kanban / Tabla Dinámica:** Filtra, busca y clasifica a los candidatos en un sistema de estatus personalizables.
- 📝 **Requisiciones y Tiempos de Contratación:** Centraliza los perfiles de vacantes.
- 🔒 **Gestión de Permisos:** Sistema granular de permisos desde el Frontend. Un administrador puede limitar qué secciones puede ver o editar cada usuario.
- 🛠 **Flujos de Trabajo Dinámicos:** Las entrevistas y trámites pueden modificarse en tiempo real. 
- 🌓 **Modo Oscuro Integrado:** Interfaz moderna (tema Emerald Green) optimizada para cuidar la vista en sesiones prolongadas.

## 🚀 Tecnologías
Este ecosistema está compuesto por dos partes principales:
1. **Frontend:** Vanilla JavaScript y CSS nativo (`app.js` y `styles.css`), con una interfaz altamente dinámica basada en DOM manipulation y eventos `fetch`.
2. **Backend (Opcional):** Un plugin de WordPress (`dashboard-rh.php`) que expone una robusta REST API (`/wp-json/dashboard-rh/v1/`), garantizando validaciones y conectividad unificada.

## 📦 Instalación (WordPress Plugin)

Si deseas utilizar el almacenamiento Backend incluido para WordPress:

1. Clona el repositorio y compila el contenido en una carpeta (ej. `talent-crm-dashboard`).
2. Sube la carpeta a tu instalación de WordPress en la ruta: `/wp-content/plugins/`.
3. Activa el plugin **"Talent CRM Dashboard"** desde el panel de administrador.
4. Usa el shortcode `[dashboard_rh]` en cualquier página o entrada para renderizar el sistema y su *iframe* seguro.

## 🛡 Permisos y Seguridad
El módulo requiere autenticación y su backend evalúa la capacidad `manage_options` (Administrador de WP). El Administrador puede acceder a la pestaña de **Privilegios** donde podrá autorizar a otros usuarios a ciertas secciones (Datos Generales, Entrevistas, Trámites, Estatus, etc).

## 📄 Licencia
Este proyecto es de código abierto y está disponible bajo la [Licencia MIT](LICENSE) - © 2026 Luis Fernando Hernández Palizada.

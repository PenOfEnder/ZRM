# Zenith Rating Manager (ZRM)

<!-- impeccable:product-schema 1 -->

## Platform

web (`Mobile-First` 360px+ a Escritorio)

## Stack

SvelteKit 2 + Svelte 5 + TypeScript (`strict: true`), Tailwind CSS 4, Node.js con Fastify 5, PostgreSQL 17 con Drizzle ORM, Zod, ExcelJS, PDFKit, Argon2id, `pnpm` y Docker Compose.

## Brand Identity (`brand-zrm`)

- **Tagline oficial:** *Precisión académica en tiempo real.*
- **Paleta:** `Midnight Navy` `#0B1F3A`, `Institutional Blue` `#144C8E`, `Zenith Teal` `#0F828C`, `Apex Cyan` `#1AB2BF` (exclusivo sobre `#0B1F3A`), `Pure Paper` `#FFFFFF`, `Ice Surface` `#F4F7FB`, `Hairline Mist` `#D6E2F0` (`1px`).
- **Semáforo Kárdex:** Acreditado (`OK` `#1C8056`), En riesgo (`AL` `#C27812`), No acreditado (`RP` `#B91C1C`).
- **Tipografías:** `Libre Franklin` (`400–800`) para interfaz y titulares; `IBM Plex Mono` (`400–600`, `tabular-nums`) para calificaciones, matrículas, ponderaciones e IPs de auditoría.
- **Activos vectoriales:** `apps/web/static/brand/zrm-*.svg` y `apps/web/static/favicon.svg`.

## Capabilities and Invariants (`ERS_ZRM_AGENT_SPEC.md`)

- **Esquema Relacional de 18 Entidades + Auxiliares:** Especialización atómica 1:1 (`students`, `teachers`, `administrators`) vinculada a `users`, `roles` y `campuses` (Apizaco y Puebla).
- **Rubros de Evaluación y Cupo:** Tabla relacional `evaluation_items` sincronizada con proyección de exportación, validando $\sum \text{weight} \le 100\%$ (`422`) y cupo máximo por grupo (`409`).
- **Sábana Digital con Doble Verificación:** Captura masiva con validación en vivo `[0.00, 10.00]`, modal de doble confirmación con tabla de diferencias (`Anterior → Nuevo`) que actualiza el Kárdex en tiempo real, más bloqueo por cierre de acta y flujo de correcciones aprobadas por administración.
- **Semáforo Configurable por Materia/Grupo:** Umbrales configurables en base de datos con valores predeterminados $\ge 8.00$ (Verde), $6.00\text{–}7.99$ (Ámbar) y $< 6.00$ (Rojo).
- **CMS y Auditoría Transaccional:** Publicaciones con estados `draft | published | archived`, `viewCount` (`contador_vistas`), *likes* únicos por usuario y bitácora `audit_logs` con `before`/`after` en `JSONB` e `INET source_ip`.

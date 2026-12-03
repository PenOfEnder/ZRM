# Zenith Rating Manager (ZRM)

> **Tagline oficial:** *Precisión académica en tiempo real.*

Plataforma web integral *Mobile-First* de gestión académica, control escolar, evaluación ponderada y portal institucional desarrollada para **English Informatics Institute** (planteles **Apizaco, Tlaxcala** y **Puebla, Puebla**).

Cumple con la **Especificación de Requerimientos de Software (`ERS_ZRM_AGENT_SPEC.md`)** y el sistema de identidad corporativa **`brand-zrm`**.

---

## 1. Arquitectura y Stack Tecnológico

* **Frontend (`apps/web`):** SvelteKit 2 + Svelte 5 + TypeScript (`strict: true`) + Tailwind CSS 4.
* **Identidad Visual (`brand-zrm`):**
  * Paleta oficial: `Midnight Navy` (`#0B1F3A`), `Institutional Blue` (`#144C8E`), `Zenith Teal` (`#0F828C`), `Apex Cyan` (`#1AB2BF` sobre `#0B1F3A`), `Pure Paper` (`#FFFFFF`), `Ice Surface` (`#F4F7FB`) y bordes `Hairline Mist` (`1px solid #D6E2F0`).
  * Semáforo Kárdex: Acreditado (`OK` `#1C8056` sobre `#DCFCE7`), En riesgo (`AL` `#C27812` sobre `#FEF3C7`), No acreditado (`RP` `#B91C1C` sobre `#FEE2E2`).
  * Tipografías: `Libre Franklin` (UI/Display) e `IBM Plex Mono` (`tabular-nums` para calificaciones, matrículas, ponderaciones e IPs de auditoría).
  * Vectores SVG oficiales instalados en `apps/web/static/brand/` y `apps/web/static/favicon.svg`.
* **Backend (`apps/api`):** Node.js + Fastify 5 + Zod + Drizzle ORM sobre **PostgreSQL 17** (18 entidades relacionales ERS + 3 tablas operativas auxiliares).
* **Seguridad y Reportes:** Argon2id, sesiones revocables con registro de IP (`INET`), sanitización HTML contra XSS, exportación/importación Excel (`.xlsx` con ExcelJS) y reportes oficiales en PDF (PDFKit).

---

## 2. Capacidades e Invariantes ERS Implementadas

1. **Modelo Relacional de 18 Entidades + Especialización 1:1 Atómica (`RF-01`, `RF-02`):**
   * Tablas `roles`, `campuses` (Apizaco y Puebla), `users`, `students` (matrícula, estado académico, tutor), `teachers` (número de empleado, especialidad), `administrators` (cargo), `sessions` (con `source_ip` y `active`), `academic_periods`, `courses`, `groups`, `enrollments`, `evaluation_items`, `grades`, `categories`, `posts`, `post_categories`, `post_likes` y `audit_logs` (más `programs`, `grade_corrections` e `inquiries`).
2. **Control de Cupo y Rubros Ponderados (`RF-03`, `RF-04`):**
   * Validación transaccional con bloqueo `FOR UPDATE` del cupo máximo del grupo (`409 Conflict` al intentar exceder `maxCapacity`).
   * Gestión de rubros de evaluación verificando que la suma de ponderaciones no exceda `100.00 %` (`422 Unprocessable Entity` indicando el porcentaje disponible).
3. **Sábana Digital con Doble Verificación + Kárdex en Tiempo Real (`RF-05`, `RF-06`):**
   * Validación en vivo de calificaciones en `[0.00, 10.00]` con máximo 2 decimales y recálculo instantáneo de porcentaje evaluado, promedio parcial/final y semáforo.
   * **Modal de Doble Verificación (2 pasos):** Paso 1 muestra la tabla comparativa de cambios (`Anterior → Nuevo`); Paso 2 confirma la actualización transaccional en tiempo real del Kárdex estudiantil y la firma en auditoría.
   * **Cierre Oficial de Acta y Correcciones Auditadas:** Una vez cerrado/publicado el grupo, las modificaciones directas quedan bloqueadas y requieren solicitud de corrección revisada por un Administrador.
4. **Semáforo Académico Configurable por Materia/Grupo:**
   * Valores predeterminados ERS: Verde (`OK Acreditado`) $\ge 8.00$, Ámbar (`AL En riesgo`) $6.00\text{–}7.99$, Rojo (`RP No acreditado`) $< 6.00$, personalizables al crear o editar cada materia o grupo.
5. **Portal Institucional, CMS y Auditoría JSONB (`RF-07`, `RF-08`):**
   * Flujo de estados (`draft`, `published`, `archived`), incremento atómico de `viewCount` (`contador_vistas`), *likes* idempotentes únicos por usuario y visor de auditoría filtrable con *diff* `JSONB` (`before` vs. `after`) e `ip_origen`.

---

## 3. Ejecución Local y Verificación

1. `pnpm install`
2. `docker compose up -d db`
3. Configura `apps/api/.env` (a partir de `.env.example`) con `ADMIN_EMAIL` y `ADMIN_PASSWORD` ($\ge 12$ caracteres).
4. `pnpm db:seed` (sincroniza idempotentemente el esquema ERS de 18+3 tablas y carga roles, sedes Apizaco/Puebla, materias base y administrador).
5. `pnpm dev` (Web en `http://localhost:5173`, API en `http://localhost:4000`).

### Comandos de Validación

* `pnpm check` — Verificación estricta de tipos en Backend (`tsc --noEmit`) y Frontend (`svelte-check`).
* `pnpm test` — Pruebas unitarias de cálculo ponderado, promedios parciales, rubros y semáforo Kárdex con Vitest.
* `pnpm build` — Compilación de producción de API y cliente/SSR SvelteKit.
* `pnpm test:workflow` — Recorrido E2E integral contra PostgreSQL verificando perfiles 1:1, cupo `409`, rubros $\le 100\%$, captura masiva con doble verificación, Kárdex en tiempo real, importación/exportación Excel, PDF, correcciones, vistas/likes del CMS y auditoría `JSONB`+IP.

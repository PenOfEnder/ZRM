<script lang="ts">
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import {
    AlertTriangle,
    Check,
    CheckCircle2,
    FileSpreadsheet,
    FileText,
    LockKeyhole,
    Plus,
    Save,
    Send,
    ShieldCheck,
    Upload,
    Users,
    X
  } from 'lucide-svelte';
  import { api, download, patch, post, put } from '$lib/api';
  import { session } from '$lib/session';
  import GradingEditor from '$lib/GradingEditor.svelte';
  import type { GradeCorrection, GradingItem, Group, SemaphoreCode, SemaphoreColor, UserRecord } from '$lib/types';
  import { computeClientSemaphore, formatDate, formatScore } from '$lib/types';

  type StudentRow = {
    enrollmentId: string;
    studentId: string;
    enrollmentNumber: string;
    name: string;
    email: string;
    scores: Record<string, { draft: number | null; published: number | null; notes?: string | null }>;
    draftAverage: number | null;
    publishedAverage: number | null;
    evaluatedPercentage: number;
    accumulatedPoints: number;
    partialAverage: number | null;
    finalAverage: number | null;
    effectiveAverage: number | null;
    semaphore: SemaphoreColor;
    semaphoreCode: SemaphoreCode;
    semaphoreLabel: string;
  };

  type PendingDiff = {
    enrollmentId: string;
    studentName: string;
    enrollmentNumber: string;
    itemKey: string;
    itemLabel: string;
    weight: number;
    previousScore: number | null;
    newScore: number | null;
    newAverage: number | null;
    newSemaphoreCode: SemaphoreCode;
    newSemaphoreColor: SemaphoreColor;
  };

  let group: Group | null = null;
  let students: StudentRow[] = [];
  let availableStudents: UserRecord[] = [];
  let corrections: GradeCorrection[] = [];
  let draftInputs: Record<string, Record<string, string>> = {};
  let cellErrors: Record<string, string> = {};

  let studentId = '';
  let error = '';
  let success = '';
  let busy = false;
  let loading = true;

  // Two-step Batch Verification Modal state (RF-05)
  let showBatchModal = false;
  let verificationStep: 1 | 2 = 1;
  let verificationCheck1 = false;
  let verificationCheck2 = false;

  // Official Lock / Publish Modal state
  let showPublish = false;
  let confirmPublish = false;
  let publishError = '';

  // Rubric Config Drawer/Panel
  let showGrading = false;
  let gradingItems: GradingItem[] = [];
  let passScore = 6;
  let greenThreshold = 8;

  // Quick Add Single Rubric (RF-04)
  let newRubricName = '';
  let newRubricWeight = 10;

  // Post-Publication Correction Modal
  let correctionTarget: {
    enrollmentId: string;
    studentName: string;
    itemKey: string;
    itemLabel: string;
    previousScore: number;
  } | null = null;
  let proposedScore = 0;
  let correctionReason = '';
  let correctionError = '';

  let fileInput: HTMLInputElement;
  let rosterInput: HTMLInputElement;

  $: id = $page.params.id;

  async function load() {
    const [book, users, requests] = await Promise.all([
      api<{ group: Group; students: StudentRow[] }>(`/api/groups/${id}/gradebook`),
      $session?.role === 'admin' ? api<{ users: UserRecord[] }>('/api/users?role=student') : Promise.resolve({ users: [] }),
      api<{ corrections: GradeCorrection[] }>('/api/corrections')
    ]);
    group = book.group;
    students = book.students;
    availableStudents = users.users.filter(x => !students.some(s => s.studentId === x.id) && x.active);
    corrections = requests.corrections.filter(x => x.groupId === id);
    gradingItems = book.group.gradingItems.map(x => ({ ...x }));
    passScore = Number(book.group.passScore);
    greenThreshold = Number(book.group.greenThreshold ?? 8);

    // Initialize local reactive matrix
    const nextInputs: Record<string, Record<string, string>> = {};
    for (const st of students) {
      nextInputs[st.enrollmentId] = {};
      for (const item of book.group.gradingItems) {
        const val = book.group.status === 'published' ? st.scores[item.key]?.published : st.scores[item.key]?.draft;
        nextInputs[st.enrollmentId][item.key] = val == null ? '' : Number(val).toFixed(2);
      }
    }
    draftInputs = nextInputs;
    cellErrors = {};
  }

  onMount(async () => {
    try {
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo cargar la Sábana Digital.';
    } finally {
      loading = false;
    }
  });

  function validateCellValue(raw: string): { valid: boolean; parsed: number | null; message?: string } {
    const trimmed = String(raw ?? '').trim();
    if (trimmed === '') return { valid: true, parsed: null };
    const num = Number(trimmed);
    if (!Number.isFinite(num) || Number.isNaN(num)) {
      return { valid: false, parsed: null, message: 'Valor no numérico' };
    }
    if (num < 0 || num > 10) {
      return { valid: false, parsed: null, message: 'Rango permitido: 0.00 a 10.00' };
    }
    if (!/^\d{1,2}(\.\d{1,2})?$/.test(trimmed)) {
      return { valid: false, parsed: null, message: 'Máximo 2 decimales' };
    }
    return { valid: true, parsed: Math.round(num * 100) / 100 };
  }

  function onCellInput(enrollmentId: string, itemKey: string, value: string) {
    draftInputs[enrollmentId] = { ...(draftInputs[enrollmentId] ?? {}), [itemKey]: value };
    draftInputs = { ...draftInputs };
    const check = validateCellValue(value);
    const errKey = `${enrollmentId}:${itemKey}`;
    if (!check.valid && check.message) {
      cellErrors = { ...cellErrors, [errKey]: check.message };
    } else {
      const { [errKey]: _, ...rest } = cellErrors;
      cellErrors = rest;
    }
  }

  function computeLiveRowStats(student: StudentRow, currentInputs: Record<string, string>) {
    if (!group) {
      return {
        evaluatedPercentage: 0,
        accumulatedPoints: 0,
        partialAverage: null,
        finalAverage: null,
        effectiveAverage: null,
        semaphore: { color: 'pending' as SemaphoreColor, code: 'PD' as SemaphoreCode, label: 'Pendiente' }
      };
    }
    let evalWeight = 0;
    let weightedSum = 0;
    let allFilled = group.gradingItems.length > 0;

    for (const item of group.gradingItems) {
      const raw = currentInputs?.[item.key] ?? '';
      const check = validateCellValue(raw);
      if (check.valid && check.parsed != null) {
        evalWeight += Number(item.weight);
        weightedSum += check.parsed * Number(item.weight);
      } else {
        allFilled = false;
      }
    }

    const evaluatedPercentage = Math.round(evalWeight * 100) / 100;
    const accumulatedPoints = Math.round((weightedSum / 100) * 100) / 100;
    const partialAverage = evalWeight > 0 ? Math.round((weightedSum / evalWeight) * 100) / 100 : null;
    const finalAverage = allFilled && evalWeight > 0 ? accumulatedPoints : null;
    const effectiveAverage = finalAverage ?? partialAverage;
    const semaphore = computeClientSemaphore(effectiveAverage, Number(group.passScore), Number(group.greenThreshold ?? 8));

    return { evaluatedPercentage, accumulatedPoints, partialAverage, finalAverage, effectiveAverage, semaphore };
  }

  $: liveStatsByEnrollment = Object.fromEntries(
    students.map(st => [st.enrollmentId, computeLiveRowStats(st, draftInputs[st.enrollmentId] ?? {})])
  );

  $: pendingDiffs = (() => {
    if (!group) return [] as PendingDiff[];
    const diffs: PendingDiff[] = [];
    for (const st of students) {
      const rowStats = liveStatsByEnrollment[st.enrollmentId];
      for (const item of group.gradingItems) {
        const raw = draftInputs[st.enrollmentId]?.[item.key] ?? '';
        const check = validateCellValue(raw);
        if (!check.valid) continue;
        const orig = st.scores[item.key]?.draft ?? null;
        const next = check.parsed;
        if (orig !== next) {
          diffs.push({
            enrollmentId: st.enrollmentId,
            studentName: st.name,
            enrollmentNumber: st.enrollmentNumber,
            itemKey: item.key,
            itemLabel: item.label,
            weight: item.weight,
            previousScore: orig,
            newScore: next,
            newAverage: rowStats?.effectiveAverage ?? null,
            newSemaphoreCode: rowStats?.semaphore.code ?? 'PD',
            newSemaphoreColor: rowStats?.semaphore.color ?? 'pending'
          });
        }
      }
    }
    return diffs;
  })();

  $: hasCellErrors = Object.keys(cellErrors).length > 0;
  $: createdDiffCount = pendingDiffs.filter(d => d.previousScore == null && d.newScore != null).length;
  $: modifiedDiffCount = pendingDiffs.filter(d => d.previousScore != null).length;

  function openBatchVerificationModal() {
    error = '';
    success = '';
    if (hasCellErrors) {
      error = 'Corrige las celdas con error de rango (0.00 a 10.00, máx. 2 decimales) antes de guardar.';
      return;
    }
    if (!pendingDiffs.length) {
      error = 'No hay cambios pendientes por guardar en la Sábana Digital.';
      return;
    }
    verificationStep = 1;
    verificationCheck1 = false;
    verificationCheck2 = false;
    showBatchModal = true;
  }

  async function commitBatchGrades() {
    if (!group || hasCellErrors || !verificationCheck1 || !verificationCheck2) return;
    busy = true;
    error = '';
    success = '';
    try {
      const entries = pendingDiffs.map(d => ({
        enrollmentId: d.enrollmentId,
        itemKey: d.itemKey,
        score: d.newScore
      }));
      const res = await put<{ createdCount: number; updatedCount: number; totalProcessed: number }>(
        `/api/groups/${id}/grades/batch`,
        {
          verified: true,
          verificationStep: 2,
          entries
        }
      );
      showBatchModal = false;
      success = `Sábana Digital actualizada en tiempo real (${res.createdCount} notas nuevas, ${res.updatedCount} modificadas). Kárdex y auditoría JSONB sincronizados.`;
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo guardar el lote de calificaciones.';
    } finally {
      busy = false;
    }
  }

  async function enroll() {
    if (!studentId) return;
    busy = true;
    error = '';
    success = '';
    try {
      await post(`/api/groups/${id}/enroll`, { studentId });
      studentId = '';
      success = 'Alumno inscrito correctamente.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo inscribir al alumno.';
    } finally {
      busy = false;
    }
  }

  async function updateGrading() {
    busy = true;
    error = '';
    success = '';
    try {
      await patch(`/api/groups/${id}/grading`, {
        gradingItems,
        passScore: Number(passScore),
        greenThreshold: Number(greenThreshold)
      });
      showGrading = false;
      success = 'Rubros de evaluación y umbrales de semáforo actualizados.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudieron actualizar las ponderaciones.';
    } finally {
      busy = false;
    }
  }

  async function addQuickRubric() {
    if (!newRubricName.trim()) return;
    busy = true;
    error = '';
    success = '';
    try {
      await post(`/api/groups/${id}/rubrics`, {
        name: newRubricName.trim(),
        weight: Number(newRubricWeight)
      });
      newRubricName = '';
      success = 'Rubro agregado al grupo.';
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo agregar el rubro.';
    } finally {
      busy = false;
    }
  }

  async function publish() {
    busy = true;
    error = '';
    success = '';
    publishError = '';
    try {
      await post(`/api/groups/${id}/publish`, { confirm: true });
      showPublish = false;
      confirmPublish = false;
      success = 'Acta oficial publicada y bloqueada. Cualquier cambio posterior requerirá solicitud de corrección.';
      await load();
    } catch (e) {
      publishError = e instanceof Error ? e.message : 'No se pudieron publicar las notas.';
    } finally {
      busy = false;
    }
  }

  async function exportFile(kind: 'xlsx' | 'pdf') {
    error = '';
    try {
      await download(`/api/groups/${id}/${kind === 'xlsx' ? 'export.xlsx' : 'report.pdf'}`);
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo descargar el archivo.';
    }
  }

  async function importFile(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    busy = true;
    error = '';
    success = '';
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 550_000) {
        throw new Error('Selecciona una plantilla .xlsx de menos de 550 KB.');
      }
      const base64 = await fileBase64(file);
      const result = await post<{ imported: number }>(`/api/groups/${id}/import.xlsx`, { base64 });
      success = `Importación lista: ${result.imported} alumnos actualizados en tiempo real.`;
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo importar la plantilla.';
    } finally {
      busy = false;
      if (fileInput) fileInput.value = '';
    }
  }

  function fileBase64(file: File) {
    return new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
      reader.onerror = () => reject(new Error('No se pudo leer el archivo.'));
      reader.readAsDataURL(file);
    });
  }

  async function importRoster(event: Event) {
    const file = (event.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    busy = true;
    error = '';
    success = '';
    try {
      if (!file.name.toLowerCase().endsWith('.xlsx') || file.size > 550_000) {
        throw new Error('Selecciona una plantilla .xlsx de menos de 550 KB.');
      }
      const result = await post<{ added: number; existing: number }>(`/api/groups/${id}/import-roster.xlsx`, {
        base64: await fileBase64(file)
      });
      success = `${result.added} alumnos inscritos. ${result.existing} ya estaban en el grupo.`;
      await load();
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo importar la lista.';
    } finally {
      busy = false;
      if (rosterInput) rosterInput.value = '';
    }
  }

  async function exportRoster() {
    error = '';
    try {
      await download(`/api/groups/${id}/roster.xlsx`);
    } catch (e) {
      error = e instanceof Error ? e.message : 'No se pudo descargar la plantilla.';
    }
  }

  function openCorrection(student: StudentRow, item: GradingItem) {
    const previousScore = student.scores[item.key]?.published;
    if (previousScore == null) return;
    correctionTarget = {
      enrollmentId: student.enrollmentId,
      studentName: student.name,
      itemKey: item.key,
      itemLabel: item.label,
      previousScore
    };
    proposedScore = previousScore;
    correctionReason = '';
    correctionError = '';
  }

  async function requestCorrection() {
    if (!correctionTarget) return;
    busy = true;
    correctionError = '';
    try {
      await post(`/api/groups/${id}/corrections`, {
        enrollmentId: correctionTarget.enrollmentId,
        itemKey: correctionTarget.itemKey,
        proposedScore: Number(proposedScore),
        reason: correctionReason
      });
      correctionTarget = null;
      success = 'Solicitud de corrección enviada a administración. El Kárdex se actualizará al aprobarse.';
      await load();
    } catch (e) {
      correctionError = e instanceof Error ? e.message : 'No se pudo enviar la solicitud.';
    } finally {
      busy = false;
    }
  }

  function moveDown(event: KeyboardEvent, rowIndex: number, itemKey: string) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const next = document.querySelector<HTMLInputElement>(`[data-score-row="${rowIndex + 1}"][data-score-item="${itemKey}"]`);
    next?.focus();
    next?.select();
  }

  $: totalScores = group ? students.length * group.gradingItems.length : 0;
  $: filledScores = group
    ? students.reduce(
        (count, student) =>
          count +
          group!.gradingItems.filter(item => {
            const raw = draftInputs[student.enrollmentId]?.[item.key] ?? '';
            const check = validateCellValue(raw);
            return check.valid && check.parsed != null;
          }).length,
        0
      )
    : 0;
  $: rubricSum = group ? Math.round(group.gradingItems.reduce((s, i) => s + Number(i.weight), 0) * 100) / 100 : 0;
</script>

<svelte:head><title>Sábana Digital · Zenith Rating Manager</title></svelte:head>

{#if loading}
  <div class="loading">Cargando Sábana Digital y rubros ponderados…</div>
{:else if group}
  <div class="page-heading">
    <div>
      <a class="small muted" href={$session?.role === 'admin' ? '/app/admin/groups' : '/app/teacher'}>← Volver a grupos</a>
      <div style="display: flex; align-items: center; gap: .6rem; flex-wrap: wrap; margin-top: .25rem;">
        <span class="eyebrow">{group.courseCode || 'ZRM'} · {group.term}</span>
        <span class="badge info">
          <Users size={12} /> Cupo: {students.length} / {group.maxCapacity ?? 25} ({group.availableSpots ?? Math.max(0, (group.maxCapacity ?? 25) - students.length)} disp.)
        </span>
      </div>
      <h1 class="h1">{group.courseName ? `${group.courseName} — ${group.name}` : group.name}</h1>
      <p class="muted">
        {group.schedule || 'Lun–Vie'} · {group.classroom || 'Aula A-1'} · Semáforo:
        <span class="font-mono">Verde ≥ {Number(group.greenThreshold ?? 8).toFixed(1)} · Ámbar ≥ {Number(group.passScore).toFixed(1)} · Rojo &lt; {Number(group.passScore).toFixed(1)}</span>
      </p>
    </div>
    <div class="status-badges">
      <span class:success={group.status === 'published'} class:teal={group.status === 'draft'} class="badge">
        {group.status === 'published' ? `ACTA CERRADA ${formatDate(group.publishedAt)}` : 'CAPTURA EN TIEMPO REAL'}
      </span>
      {#if group.periodStatus === 'closed'}
        <span class="badge info"><LockKeyhole size={13} /> PERIODO CERRADO</span>
      {/if}
    </div>
  </div>

  {#if error}<div class="notice error" role="alert" style="margin-bottom: 1rem;">{error}</div>{/if}
  {#if success}<div class="notice success" role="status" style="margin-bottom: 1rem;">{success}</div>{/if}

  <div class="grade-summary card" style="margin-bottom: 1rem;">
    <div>
      <span class="eyebrow">HUD-01 · SÁBANA DIGITAL DOCENTE</span>
      <h2 class="h2" style="margin: .25rem 0;">Captura Masiva con Doble Verificación</h2>
      <p class="muted small">
        {group.status === 'draft'
          ? 'Edita las celdas (0.00 a 10.00), verifica el promedio y semáforo en vivo, y guarda mediante el modal de doble confirmación para actualizar el Kárdex en tiempo real.'
          : 'El acta final de este grupo fue cerrada. Para modificar una calificación publicada, solicita una corrección auditada a Control Escolar.'}
      </p>
    </div>
    <div class="grade-actions">
      <button class="button" on:click={() => exportFile('xlsx')}><FileSpreadsheet size={16} /> Excel</button>
      <button class="button" on:click={() => exportFile('pdf')}><FileText size={16} /> PDF</button>
      {#if group.status === 'draft' && group.periodStatus !== 'closed'}
        <button class="button" on:click={() => fileInput?.click()} disabled={busy || !students.length}>
          <Upload size={16} /> Importar Excel
        </button>
        <button class="button" on:click={() => (showGrading = !showGrading)}>
          Rubros ({rubricSum}%)
        </button>
        <button
          class="button primary"
          on:click={openBatchVerificationModal}
          disabled={busy || !pendingDiffs.length || hasCellErrors}
        >
          <ShieldCheck size={16} /> Guardar Sábana ({pendingDiffs.length})
        </button>
        <button
          class="button navy"
          on:click={() => (showPublish = true)}
          disabled={!students.length || filledScores !== totalScores || pendingDiffs.length > 0}
          title={pendingDiffs.length > 0 ? 'Guarda primero los cambios pendientes en la sábana' : 'Cerrar acta oficial del grupo'}
        >
          <LockKeyhole size={16} /> Cerrar Acta
        </button>
      {/if}
    </div>
  </div>

  <input
    bind:this={fileInput}
    class="visually-hidden"
    type="file"
    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    aria-label="Importar plantilla Excel"
    on:change={importFile}
  />

  {#if group.status === 'draft' && group.periodStatus !== 'closed'}
    <div class="capture-progress">
      <div>
        <strong>Avance de captura: {filledScores} de {totalScores} calificaciones ({rubricSum}% de rubros configurados)</strong>
        <span class="font-mono">{totalScores ? Math.round((filledScores / totalScores) * 100) : 0}%</span>
      </div>
      <div class="progress-track">
        <span style={`width: ${totalScores ? (filledScores / totalScores) * 100 : 0}%`}></span>
      </div>
      {#if pendingDiffs.length}
        <p style="color: var(--zrm-blue-700); font-weight: 600;">
          Tienes {pendingDiffs.length} {pendingDiffs.length === 1 ? 'cambio pendiente' : 'cambios pendientes'} en memoria ({createdDiffCount} nuevas, {modifiedDiffCount} modificadas). Haz clic en «Guardar Sábana» para abrir la doble verificación.
        </p>
      {/if}
    </div>
  {/if}

  {#if showGrading}
    <div class="card" style="margin-bottom: 1rem;">
      <h3 class="h3" style="margin-top: 0;">Configuración de Rubros de Evaluación y Semáforo (RF-04)</h3>
      <p class="small muted">La suma de rubros no puede exceder el 100 %. Puedes agregar rubros individuales o ajustar el plan completo si aún no hay notas registradas.</p>

      {#if rubricSum < 100}
        <form on:submit|preventDefault={addQuickRubric} style="display: flex; gap: .6rem; align-items: flex-end; flex-wrap: wrap; margin: 1rem 0; padding: .9rem; background: var(--zrm-ice-50); border: 1px solid var(--zrm-mist-200); border-radius: 8px;">
          <label class="field" style="flex: 1; min-width: 200px;">
            Agregar nuevo rubro individual (disponible: {100 - rubricSum}%)
            <input class="input" bind:value={newRubricName} placeholder="Ej. Examen Parcial 3" required />
          </label>
          <label class="field" style="width: 130px;">
            Ponderación %
            <input class="input font-mono" type="number" min="1" max="100" step="0.01" bind:value={newRubricWeight} required />
          </label>
          <button class="button primary" type="submit" disabled={busy}>
            <Plus size={16} /> Agregar rubro
          </button>
        </form>
      {/if}

      <GradingEditor bind:items={gradingItems} label="Plan completo de rubros del grupo" allowPartial={true} />
      <div class="form-grid" style="margin-top: 1rem; max-width: 480px;">
        <label class="field">
          Umbral Ámbar / Nota aprobatoria
          <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={passScore} />
        </label>
        <label class="field">
          Umbral Verde / Excelencia
          <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={greenThreshold} />
        </label>
      </div>
      <button
        class="button primary"
        style="margin-top: 1rem;"
        on:click={updateGrading}
        disabled={busy || gradingItems.reduce((sum, x) => sum + Number(x.weight), 0) > 100}
      >
        <Save size={16} /> Guardar configuración de rubros
      </button>
    </div>
  {/if}

  {#if $session?.role === 'admin' && group.status === 'draft' && group.periodStatus !== 'closed'}
    <form class="card enroll-form" on:submit|preventDefault={enroll}>
      <div>
        <strong>Inscribir alumno en el grupo (RF-03)</strong>
        <p class="small muted" style="margin: .2rem 0 0;">
          Lugares ocupados: <span class="font-mono">{students.length} / {group.maxCapacity ?? 25}</span>. Si se alcanza el cupo máximo el sistema bloqueará nuevas altas (`409 Conflict`).
        </p>
      </div>
      <select class="select" aria-label="Alumno a inscribir" bind:value={studentId} required>
        <option value="">Seleccionar alumno activo</option>
        {#each availableStudents as student}
          <option value={student.id}>{student.name} · {student.enrollmentNumber || student.email}</option>
        {/each}
      </select>
      <button class="button primary" disabled={busy || !studentId}><Plus size={16} /> Inscribir</button>
    </form>
    <div class="roster-tools">
      <span>Matrícula masiva por plantilla:</span>
      <button class="button" on:click={exportRoster}><FileSpreadsheet size={15} /> Descargar plantilla</button>
      <button class="button" disabled={busy} on:click={() => rosterInput?.click()}><Upload size={15} /> Importar lista Excel</button>
      <input
        bind:this={rosterInput}
        class="visually-hidden"
        tabindex="-1"
        type="file"
        accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        aria-label="Importar lista de alumnos"
        on:change={importRoster}
      />
    </div>
  {/if}

  {#if students.length}
    <p class="table-hint">Desliza horizontalmente para ver todos los rubros y el semáforo →</p>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="table-wrap grade-table-wrap" role="region" aria-label="Sábana Digital de Calificaciones" tabindex="0">
      <table class="table grade-table">
        <thead>
          <tr>
            <th>Estudiante / Matrícula</th>
            {#each group.gradingItems as item}
              <th>
                {item.label}
                <small class="font-mono">{item.weight}%</small>
              </th>
            {/each}
            <th>% Eval.</th>
            <th>Promedio Real</th>
            <th>Semáforo Kárdex</th>
          </tr>
        </thead>
        <tbody>
          {#each students as student, rowIndex}
            {@const liveRow = liveStatsByEnrollment[student.enrollmentId]}
            <tr>
              <td>
                <strong>{student.name}</strong>
                <small class="font-mono">{student.enrollmentNumber} · {student.email}</small>
              </td>
              {#each group.gradingItems as item}
                {@const errKey = `${student.enrollmentId}:${item.key}`}
                {@const cellErr = cellErrors[errKey]}
                {@const currentRaw = draftInputs[student.enrollmentId]?.[item.key] ?? ''}
                {@const isModified =
                  group.status === 'draft' &&
                  validateCellValue(currentRaw).valid &&
                  validateCellValue(currentRaw).parsed !== (student.scores[item.key]?.draft ?? null)}
                <td>
                  {#if group.status === 'draft' && group.periodStatus !== 'closed'}
                    <input
                      class="input score-input font-mono"
                      class:input-error={Boolean(cellErr)}
                      class:input-modified={isModified}
                      type="text"
                      inputmode="decimal"
                      placeholder="—"
                      data-score-row={rowIndex}
                      data-score-item={item.key}
                      aria-label={`Calificación de ${item.label} para ${student.name}`}
                      value={currentRaw}
                      on:input={e => onCellInput(student.enrollmentId, item.key, e.currentTarget.value)}
                      on:keydown={e => moveDown(e, rowIndex, item.key)}
                    />
                    {#if cellErr}
                      <small style="color: var(--zrm-danger-600); font-weight: 600;">{cellErr}</small>
                    {:else if isModified}
                      <small style="color: var(--zrm-teal-600); font-weight: 600;">Modificado</small>
                    {:else}
                      <small>{student.scores[item.key]?.draft == null ? 'Sin capturar' : 'En Kárdex'}</small>
                    {/if}
                  {:else}
                    <strong class="published-score font-mono">{formatScore(student.scores[item.key]?.published)}</strong>
                    {#if $session?.role === 'teacher' && group.periodStatus !== 'closed'}
                      {#if corrections.some(x => x.enrollmentId === student.enrollmentId && x.itemKey === item.key && x.status === 'pending')}
                        <small class="pending-note">Corrección en revisión</small>
                      {:else}
                        <button class="correction-link" on:click={() => openCorrection(student, item)}>Solicitar corrección</button>
                      {/if}
                    {/if}
                  {/if}
                </td>
              {/each}
              <td class="font-mono">{liveRow?.evaluatedPercentage ?? 0}%</td>
              <td>
                <strong class="average-score font-mono">
                  {formatScore(liveRow?.effectiveAverage)}
                </strong>
                {#if liveRow && liveRow.evaluatedPercentage > 0 && liveRow.evaluatedPercentage < 100}
                  <small>Parcial ({liveRow.accumulatedPoints} pts)</small>
                {/if}
              </td>
              <td>
                {#if liveRow?.semaphore}
                  <span class={`badge ${liveRow.semaphore.color}`}>
                    {liveRow.semaphore.code} · {liveRow.semaphore.label}
                  </span>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {:else}
    <div class="card empty">
      <strong>Aún no hay alumnos inscritos en este grupo.</strong>
      {#if $session?.role === 'admin' && group.status === 'draft'}
        Usa el selector superior o importa una plantilla Excel para inscribir alumnos.
      {:else}
        Solicita a Control Escolar la inscripción de estudiantes en este grupo.
      {/if}
    </div>
  {/if}
{/if}

<!-- MODAL DE DOBLE VERIFICACIÓN (RF-05: 2-Step Verification before Batch Transactional Commit) -->
{#if showBatchModal && group}
  <div class="modal-backdrop" role="presentation">
    <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="batch-modal-title" style="width: min(100%, 680px);">
      <button class="modal-close" aria-label="Cerrar" on:click={() => (showBatchModal = false)}><X size={18} /></button>
      <div style="display: flex; align-items: center; gap: .6rem;">
        <span class="badge teal">PASO {verificationStep} DE 2</span>
        <span class="eyebrow">DOBLE VERIFICACIÓN DE SÁBANA DIGITAL</span>
      </div>
      <h2 id="batch-modal-title" class="h2" style="margin: .5rem 0;">
        {verificationStep === 1 ? 'Paso 1: Revisión de resumen de cambios' : 'Paso 2: Confirmación de impacto en Kárdex en tiempo real'}
      </h2>

      {#if verificationStep === 1}
        <p class="small muted">
          Verifica el desglose de calificaciones antes de continuar: <strong>{createdDiffCount}</strong> capturas nuevas y <strong>{modifiedDiffCount}</strong> modificaciones sobre <strong>{pendingDiffs.length}</strong> celdas.
        </p>
        <div class="table-wrap" style="max-height: 260px; margin: 1rem 0;">
          <table class="table" style="min-width: 480px; font-size: .82rem;">
            <thead>
              <tr>
                <th>Estudiante</th>
                <th>Rubro</th>
                <th>Cambio</th>
                <th>Nuevo Promedio</th>
              </tr>
            </thead>
            <tbody>
              {#each pendingDiffs as diff}
                <tr>
                  <td>
                    <strong>{diff.studentName}</strong>
                    <br /><span class="font-mono small muted">{diff.enrollmentNumber}</span>
                  </td>
                  <td>{diff.itemLabel} (<span class="font-mono">{diff.weight}%</span>)</td>
                  <td class="font-mono">
                    <span class="muted">{formatScore(diff.previousScore)}</span>
                    →
                    <strong style="color: var(--zrm-navy-950);">{formatScore(diff.newScore)}</strong>
                  </td>
                  <td>
                    <span class={`badge ${diff.newSemaphoreColor}`}>
                      {formatScore(diff.newAverage)} {diff.newSemaphoreCode}
                    </span>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
        <label class="confirm">
          <input type="checkbox" bind:checked={verificationCheck1} />
          Verificación 1/2: He cotejado los {pendingDiffs.length} cambios listados contra mis registros de evaluación.
        </label>
        <div class="modal-actions">
          <button class="button" on:click={() => (showBatchModal = false)}>Cancelar</button>
          <button class="button primary" disabled={!verificationCheck1} on:click={() => (verificationStep = 2)}>
            Continuar al Paso 2 →
          </button>
        </div>
      {:else}
        <div class="notice" style="background: var(--zrm-ice-50); border-color: var(--zrm-mist-200); margin: 1rem 0;">
          <strong>Impacto transaccional ACID y Kárdex en tiempo real:</strong>
          <ul style="margin: .5rem 0 0; padding-left: 1.2rem; font-size: .85rem; color: var(--zrm-ink-800);">
            <li>Las <strong>{pendingDiffs.length}</strong> calificaciones se guardarán en una sola transacción PostgreSQL.</li>
            <li>El Kárdex móvil de cada estudiante reflejará de inmediato su nuevo promedio y semáforo.</li>
            <li>Cada cambio quedará firmado en <code>auditoria_cambios</code> con tu usuario, valores JSONB anteriores/nuevos e IP de origen.</li>
          </ul>
        </div>
        <label class="confirm">
          <input type="checkbox" bind:checked={verificationCheck2} />
          Verificación 2/2: Autorizo la publicación en tiempo real de estas calificaciones y su registro en auditoría.
        </label>
        <div class="modal-actions">
          <button class="button" on:click={() => (verificationStep = 1)}>← Volver al Paso 1</button>
          <button class="button primary" disabled={!verificationCheck2 || busy} on:click={commitBatchGrades}>
            <CheckCircle2 size={16} /> {busy ? 'Guardando transacción…' : 'Confirmar y Guardar en Kárdex'}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if correctionTarget}
  <div class="modal-backdrop" role="presentation">
    <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="correction-title">
      <button class="modal-close" aria-label="Cerrar" on:click={() => (correctionTarget = null)}><X size={18} /></button>
      <span class="eyebrow">VERIFICACIÓN POST-CIERRE</span>
      <h2 id="correction-title" class="h2">Solicitar corrección auditada</h2>
      <p>
        <strong>{correctionTarget.studentName}</strong> · {correctionTarget.itemLabel}. Nota oficial actual:
        <strong class="font-mono">{correctionTarget.previousScore.toFixed(2)}</strong>
      </p>
      {#if correctionError}<div class="notice error" role="alert">{correctionError}</div>{/if}
      <div class="correction-fields">
        <label class="field">
          Nueva calificación propuesta (0.00–10.00)
          <input class="input font-mono" type="number" min="0" max="10" step="0.01" bind:value={proposedScore} />
        </label>
        <label class="field">
          Motivo justificado del cambio (mín. 12 caracteres)
          <textarea
            class="textarea"
            minlength="12"
            maxlength="1000"
            bind:value={correctionReason}
            placeholder="Explica la evidencia académica que respalda la corrección"
          ></textarea>
        </label>
      </div>
      <p class="small muted">La calificación oficial no cambiará en el Kárdex hasta que un Administrador apruebe esta solicitud.</p>
      <div class="modal-actions">
        <button class="button" on:click={() => (correctionTarget = null)}>Cancelar</button>
        <button
          class="button primary"
          disabled={busy ||
            correctionReason.trim().length < 12 ||
            proposedScore === correctionTarget.previousScore ||
            Number(proposedScore) < 0 ||
            Number(proposedScore) > 10}
          on:click={requestCorrection}
        >
          <Send size={16} /> Enviar a Control Escolar
        </button>
      </div>
    </div>
  </div>
{/if}

{#if showPublish}
  <div class="modal-backdrop" role="presentation">
    <div class="modal card" role="dialog" aria-modal="true" aria-labelledby="publish-title">
      <div class="modal-icon"><LockKeyhole size={22} /></div>
      <h2 id="publish-title" class="h2">Cerrar y Oficializar Acta del Grupo</h2>
      <p>
        Al cerrar el acta del grupo, la captura directa quedará bloqueada y cualquier rectificación posterior requerirá aprobación de Control Escolar mediante solicitud de corrección.
      </p>
      {#if publishError}<div class="notice error" role="alert">{publishError}</div>{/if}
      <label class="confirm">
        <input type="checkbox" bind:checked={confirmPublish} /> Confirmo que el 100 % de las evaluaciones del grupo están completas y verificadas.
      </label>
      <div class="modal-actions">
        <button
          class="button"
          on:click={() => {
            showPublish = false;
            confirmPublish = false;
            publishError = '';
          }}
        >
          Cancelar
        </button>
        <button class="button primary" disabled={!confirmPublish || busy} on:click={publish}>
          <Check size={16} /> Confirmar cierre de acta
        </button>
      </div>
    </div>
  </div>
{/if}

<style>
  .grade-summary { display: flex; justify-content: space-between; align-items: end; gap: 1rem; }
  .grade-summary p { margin: 0; max-width: 62ch; }
  .grade-actions { display: flex; gap: .55rem; flex-wrap: wrap; }
  .status-badges { display: flex; gap: .4rem; flex-wrap: wrap; }
  .visually-hidden { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
  .capture-progress {
    margin-bottom: 1rem;
    padding: .95rem 1.2rem;
    border-radius: var(--zrm-radius-md);
    background: var(--zrm-paper);
    border: 1px solid var(--zrm-mist-200);
  }
  .capture-progress > div:first-child { display: flex; justify-content: space-between; gap: 1rem; font-size: .86rem; }
  .capture-progress p { margin: .55rem 0 0; font-size: .8rem; line-height: 1.45; }
  .progress-track { height: 6px; border-radius: 999px; background: var(--zrm-mist-200); margin-top: .6rem; overflow: hidden; }
  .progress-track span { display: block; height: 100%; border-radius: inherit; background: var(--zrm-teal-600); transition: width .3s ease-out; }
  .enroll-form { display: flex; align-items: center; gap: 1rem; margin-bottom: 1rem; }
  .enroll-form .select { max-width: 360px; margin-left: auto; }
  .roster-tools { display: flex; align-items: center; flex-wrap: wrap; gap: .55rem; margin: -.25rem 0 1rem; }
  .roster-tools span { color: var(--zrm-steel-500); font-size: .82rem; margin-right: .35rem; }
  .roster-tools .button { min-height: 36px; padding: .4rem .72rem; font-size: .8rem; }
  .grade-table { min-width: 820px; font-variant-numeric: tabular-nums; }
  .table-hint { display: none; }
  .grade-table-wrap { position: relative; max-height: min(72vh, 760px); }
  .grade-table thead th { position: sticky; top: 0; z-index: 2; box-shadow: 0 1px var(--zrm-mist-200); }
  .grade-table thead th:first-child { z-index: 4; }
  .grade-table th:first-child, .grade-table td:first-child {
    position: sticky;
    left: 0;
    z-index: 1;
    background: var(--zrm-paper);
    box-shadow: 1px 0 var(--zrm-mist-200);
  }
  .grade-table th:first-child { background: var(--zrm-ice-50); }
  .grade-table th small, .grade-table td small {
    display: block;
    color: var(--zrm-steel-500);
    margin-top: .2rem;
    font-size: .7rem;
    font-weight: 400;
    text-transform: none;
  }
  .grade-table td:first-child { min-width: 210px; }
  .score-input { width: 86px; min-height: 36px; padding: .35rem .5rem; text-align: right; font-weight: 600; }
  .score-input.input-error { border-color: var(--zrm-danger-600); background: var(--zrm-danger-bg); color: var(--zrm-danger-600); }
  .score-input.input-modified { border-color: var(--zrm-teal-600); background: #F0FDFA; }
  .published-score, .average-score { font-size: 1rem; color: var(--zrm-navy-950); }
  .correction-link {
    display: block;
    margin-top: .35rem;
    border: 0;
    background: none;
    color: var(--zrm-blue-700);
    padding: 0;
    font-size: .72rem;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .pending-note { color: var(--zrm-warn-600) !important; }
  .modal-backdrop { position: fixed; z-index: 100; inset: 0; background: rgba(11, 31, 58, 0.72); display: grid; place-items: center; padding: 1rem; }
  .modal { width: min(100%, 540px); position: relative; }
  .modal-icon { width: 44px; height: 44px; display: grid; place-items: center; background: var(--zrm-ice-50); color: var(--zrm-blue-700); border-radius: 8px; border: 1px solid var(--zrm-mist-200); }
  .modal h2 { margin: .8rem 0 .5rem; }
  .modal p { color: var(--zrm-steel-500); line-height: 1.55; }
  .modal-close { position: absolute; right: 1.1rem; top: 1.1rem; border: 0; background: transparent; color: var(--zrm-steel-500); }
  .correction-fields { display: grid; gap: 1rem; }
  .correction-fields .field:first-child { max-width: 180px; }
  .confirm {
    display: flex;
    gap: .65rem;
    align-items: flex-start;
    padding: .9rem 1rem;
    background: var(--zrm-ice-50);
    border: 1px solid var(--zrm-mist-200);
    border-radius: 8px;
    font-size: .86rem;
    font-weight: 600;
    color: var(--zrm-navy-950);
  }
  .confirm input { margin-top: .2rem; accent-color: var(--zrm-blue-700); }
  .modal-actions { display: flex; justify-content: end; gap: .6rem; margin-top: 1.3rem; }
  @media (max-width: 720px) {
    .grade-summary, .enroll-form { flex-direction: column; align-items: stretch; }
    .enroll-form .select { max-width: none; margin-left: 0; }
    .table-hint { display: block; margin: .6rem 0 .4rem; color: var(--zrm-blue-700); font-size: .78rem; font-weight: 600; }
  }
</style>

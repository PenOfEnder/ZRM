<script lang="ts">
  import { Plus, Trash2 } from 'lucide-svelte';
  import type { GradingItem } from './types';
  export let items: GradingItem[];
  export let label = 'Rubros de Evaluación Ponderada';
  export let allowPartial = false;
  $: total = Math.round(items.reduce((sum, item) => sum + Number(item.weight || 0), 0) * 100) / 100;
  $: available = Math.round(Math.max(0, 100 - total) * 100) / 100;
  $: isValid = allowPartial ? total > 0 && total <= 100 : total === 100;
  function update(index: number, field: keyof GradingItem, value: string) {
    items = items.map((item, i) => (i === index ? { ...item, [field]: field === 'weight' ? Number(value) : value } : item));
  }
  function add() {
    items = [...items, { key: `rubro_${items.length + 1}`, label: '', weight: available > 0 ? available : 10 }];
  }
  function remove(index: number) {
    items = items.filter((_, i) => i !== index);
  }
</script>

<div class="grading-editor">
  <div class="grading-title">
    <div>
      <strong>{label}</strong>
      <p class="small muted">La suma de ponderaciones no puede exceder 100 % (Disponible: <span class="font-mono">{available}%</span>).</p>
    </div>
    <span class:valid={isValid} class:over={total > 100} class="total font-mono">{total} / 100 %</span>
  </div>
  <div class="weight-bar" aria-hidden="true">
    <span style={`width: ${Math.min(100, total)}%; background: ${total > 100 ? 'var(--zrm-danger-600)' : total === 100 ? 'var(--zrm-success-600)' : 'var(--zrm-teal-600)'}`}></span>
  </div>
  <div class="grading-rows">
    {#each items as item, index}
      <div class="grading-row">
        <label class="field">
          Clave técnica
          <input
            class="input font-mono"
            value={item.key}
            on:input={e => update(index, 'key', e.currentTarget.value.toLowerCase().replace(/[^a-z0-9_-]/g, '_'))}
            placeholder="ej. parcial_1"
            required
          />
        </label>
        <label class="field">
          Nombre del rubro
          <input
            class="input"
            value={item.label}
            on:input={e => update(index, 'label', e.currentTarget.value)}
            placeholder="Ej. Parcial 1"
            required
          />
        </label>
        <label class="field">
          Peso %
          <input
            class="input font-mono"
            type="number"
            min="1"
            max="100"
            step="0.01"
            value={item.weight}
            on:input={e => update(index, 'weight', e.currentTarget.value)}
            required
          />
        </label>
        <button class="button" type="button" aria-label="Quitar rubro" on:click={() => remove(index)} disabled={items.length === 1}>
          <Trash2 size={16} />
        </button>
      </div>
    {/each}
  </div>
  <button class="button" type="button" on:click={add} disabled={items.length >= 12 || total >= 100}>
    <Plus size={16} /> Añadir rubro de evaluación
  </button>
  {#if total > 100}
    <p class="small" style="color: var(--zrm-danger-600); margin-top: .6rem;">
      Excede 100 % por {(total - 100).toFixed(2)} %. Ajusta los pesos antes de guardar.
    </p>
  {:else if !allowPartial && total !== 100}
    <p class="small" style="color: var(--zrm-warn-600); margin-top: .6rem;">
      Faltan {available} % por asignar para completar el 100 % del curso.
    </p>
  {/if}
</div>

<style>
  .grading-editor { border: 1px solid var(--zrm-mist-200); border-radius: var(--zrm-radius-md); padding: 1.2rem; background: var(--zrm-ice-50); }
  .grading-title { display: flex; justify-content: space-between; gap: 1rem; align-items: start; margin-bottom: .75rem; }
  .grading-title p { margin: .25rem 0 0; }
  .weight-bar { height: 6px; border-radius: 999px; background: var(--zrm-mist-200); overflow: hidden; margin-bottom: 1rem; }
  .weight-bar span { display: block; height: 100%; transition: width .25s ease-out; }
  .total { display: inline-flex; border-radius: 999px; padding: .3rem .75rem; background: var(--zrm-warn-badge); color: var(--zrm-warn-600); font-size: .78rem; font-weight: 600; white-space: nowrap; }
  .total.valid { background: var(--zrm-success-badge); color: var(--zrm-success-600); }
  .total.over { background: var(--zrm-danger-badge); color: var(--zrm-danger-600); }
  .grading-rows { display: grid; gap: .7rem; margin-bottom: 1rem; }
  .grading-row { display: grid; grid-template-columns: 1fr 1.7fr 100px 44px; gap: .6rem; align-items: end; }
  .grading-row button { min-width: 42px; padding: .5rem; }
  @media (max-width: 700px) {
    .grading-row { grid-template-columns: 1fr 1fr 44px; }
    .grading-row .field:nth-child(2) { grid-column: 1 / -1; grid-row: 1; }
    .grading-row button { grid-column: 3; grid-row: 2; }
  }
</style>

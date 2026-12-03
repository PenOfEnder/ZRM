<script lang="ts">
  import { ArrowRight } from 'lucide-svelte';
  import { post } from './api';
  export let kind: 'contact' | 'admissions' = 'contact';
  let name = ''; let email = ''; let message = ''; let busy = false; let error = ''; let sent = false;
  async function submit() {
    busy = true; error = '';
    try { await post('/api/inquiries', { name, email, message, kind }); sent = true; name = ''; email = ''; message = ''; }
    catch (e) { error = e instanceof Error ? e.message : 'No se pudo enviar tu mensaje.'; } finally { busy = false; }
  }
</script>
{#if sent}<div class="notice success" role="status">Recibimos tu mensaje. El equipo de English Informatics podrá revisarlo desde su portal.</div>{:else}<form class="stack" on:submit|preventDefault={submit}><label class="field">Nombre completo<input class="input" bind:value={name} minlength="2" maxlength="120" required autocomplete="name" /></label><label class="field">Correo electrónico<input class="input" type="email" bind:value={email} maxlength="254" required autocomplete="email" /></label><label class="field">Mensaje<textarea class="textarea" bind:value={message} minlength="10" maxlength="3000" required placeholder={kind === 'admissions' ? 'Cuéntanos qué programa te interesa…' : '¿En qué podemos ayudarte?'}></textarea></label>{#if error}<div class="notice error" role="alert">{error}</div>{/if}<button class="button primary" disabled={busy}>{busy ? 'Enviando…' : 'Enviar mensaje'} <ArrowRight size={17} /></button></form>{/if}

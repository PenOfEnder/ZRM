<script lang="ts">
  import '../app.css';
  import { onMount } from 'svelte';
  import { onNavigate } from '$app/navigation';
  import { refreshSession } from '$lib/session';
  import { revealMotion } from '$lib/motion';
  onMount(() => { refreshSession(); });
  onNavigate(navigation => {
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    return new Promise<void>(resolve => {
      document.startViewTransition(async () => {
        resolve();
        await navigation.complete;
      });
    });
  });
</script>

<div class="site-root" use:revealMotion><slot /></div>

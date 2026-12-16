<script lang="ts">
  interface Props { settingsOpen: boolean; onSettings: () => void; }
  let { settingsOpen, onSettings }: Props = $props();
  let menuOpen = $state(false);
  let masthead = $state<HTMLElement | null>(null);
  let menuButton = $state<HTMLButtonElement | null>(null);

  function closeMenuOnOutside(event: PointerEvent): void {
    if (menuOpen && event.target instanceof Node && !masthead?.contains(event.target)) {
      menuOpen = false;
    }
  }

  function closeMenuOnEscape(event: KeyboardEvent): void {
    if (event.key === "Escape" && menuOpen) {
      menuOpen = false;
      menuButton?.focus();
    }
  }
</script>

<svelte:window onpointerdown={closeMenuOnOutside} onkeydown={closeMenuOnEscape} />

<header class="v2-masthead" bind:this={masthead}>
  <a class="v2-brand" href="/v2" aria-label="Is AI Good Yet home">is-ai-good-yet.com <span aria-hidden="true">█</span></a>
  <p>ALL AI DOMAINS</p>
  <button
    bind:this={menuButton}
    class="v2-menu"
    type="button"
    aria-expanded={menuOpen}
    aria-controls="v2-navigation"
    onclick={() => (menuOpen = !menuOpen)}>[ MENU ]</button>
  <nav id="v2-navigation" class:v2-nav--open={menuOpen} aria-label="V2 sections">
    <a href="#feed" onclick={() => (menuOpen = false)}>FEED</a>
    <a href="#evidence" onclick={() => (menuOpen = false)}>HN EVIDENCE</a>
    <a href="#history" onclick={() => (menuOpen = false)}>HISTORY</a>
    <a href="#method" onclick={() => (menuOpen = false)}>METHOD</a>
    <button
      type="button"
      aria-expanded={settingsOpen}
      aria-controls="v2-display-control"
      onclick={() => {
        menuButton?.focus();
        menuOpen = false;
        onSettings();
      }}>[ CTRL ]</button>
  </nav>
</header>

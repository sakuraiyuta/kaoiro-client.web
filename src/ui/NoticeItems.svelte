<script lang="ts">
  import { i18n } from "../i18n/index.svelte";
  import { items, columns, type Notifier } from "../notifier.svelte";
  import Dialog from "./Dialog.svelte";
  import SoundSwitch from "./SoundSwitch.svelte";

  let { notifier, onclose }: { notifier: Notifier; onclose: () => void } = $props();
  const t = $derived(i18n.t.notices);
  const state = $derived(notifier.state);
</script>

<Dialog title={t.heading} light closeAtHeading focusTitle {onclose}>
  {#if notifier.insecure}
    <p role="status">{t.insecure.items}</p>
  {:else if state === "unavailable"}
    <p role="status">{t.states[notifier.unavailable]}</p>
  {:else if state !== "on"}
    <p role="status">{state === "off" || state === "failed" ? t.disabled : t.states[state]}</p>
  {/if}
  <SoundSwitch sound={notifier.sound} preview={notifier.insecure || state === "on"} />
  <table>
    <thead>
      <tr>
        <th scope="col">{t.item}</th>
        {#each columns as column}<th scope="col">{t.columns[column]}</th>{/each}
      </tr>
    </thead>
    <tbody>
      {#each items as item}
        <tr>
          <th scope="row">{t.rows[item]}</th>
          {#each columns as column}
            <td>
              <label>
                <input
                  type="checkbox"
                  aria-label="{t.rows[item]} {t.columns[column]}"
                  checked={!(notifier.insecure && column === "notice") &&
                    notifier.enabled(item, column)}
                  disabled={column === "notice"
                    ? notifier.insecure
                    : !notifier.sound.on ||
                      (!notifier.insecure && !notifier.enabled(item, "notice"))}
                  onchange={(event) => notifier.choose(item, column, event.currentTarget.checked)}
                />
              </label>
            </td>
          {/each}
        </tr>
      {/each}
    </tbody>
  </table>
  {#if !notifier.insecure}<p>{t.separate}</p>{/if}
</Dialog>

<style>
  table {
    max-width: 30em;
    border-collapse: collapse;
    font-size: var(--fs-small);
  }
  th,
  td {
    border-bottom: 1px solid var(--line);
    padding: 0;
  }
  th:first-child {
    padding-left: 0;
    font-weight: normal;
    text-align: left;
    overflow-wrap: anywhere;
  }
  thead th {
    font-weight: normal;
    padding: 6px 5px;
    color: var(--sub);
  }
  label {
    display: grid;
    place-items: center;
    min-width: 44px;
    min-height: 44px;
  }
  input {
    width: 18px;
    height: 18px;
    accent-color: var(--act);
  }
</style>

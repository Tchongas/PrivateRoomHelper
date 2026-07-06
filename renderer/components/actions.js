export function initActions(api) {
  const input = document.getElementById('inputParam');
  const btn = document.getElementById('btnRun');

  btn.addEventListener('click', async () => {
    await api.runMacro(input.value);
  });
}

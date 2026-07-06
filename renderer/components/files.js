export function initFiles(api) {
  const list = document.getElementById('fileList');
  const count = document.getElementById('fileCount');
  const addBtn = document.getElementById('btnAdd');
  const clearBtn = document.getElementById('btnClear');

  let files = [];

  function updateCount() {
    count.textContent = `${files.length} file${files.length === 1 ? '' : 's'}`;
  }

  function render() {
    list.innerHTML = '';
    files.forEach((file, index) => {
      const li = document.createElement('li');
      li.textContent = file;

      const removeBtn = document.createElement('button');
      removeBtn.textContent = 'Remove';
      removeBtn.setAttribute('aria-label', `Remove ${file}`);
      removeBtn.className = 'btn-danger';
      removeBtn.addEventListener('click', () => {
        files.splice(index, 1);
        render();
      });

      li.appendChild(removeBtn);
      list.appendChild(li);
    });
    updateCount();
  }

  addBtn.addEventListener('click', async () => {
    const selected = await api.selectFiles();
    if (selected.length) {
      files.push(...selected);
      render();
    }
  });

  clearBtn.addEventListener('click', () => {
    files = [];
    render();
  });

  render();
}

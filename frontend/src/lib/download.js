/** Зберегти дані файлом JSON. */
export function downloadJson(data, filename) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  // браузер має встигнути почати завантаження
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

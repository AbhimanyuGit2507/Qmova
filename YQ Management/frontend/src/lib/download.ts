import { AuthStorage, getBackendUrl } from './api';

/** Saves a file the server makes, such as a spreadsheet. */
export async function downloadFile(path: string, filename: string): Promise<void> {
  const token = AuthStorage.get();
  const res = await fetch(`${getBackendUrl()}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    credentials: 'include',
  });
  if (!res.ok) {
    const problem = await res.json().catch(() => null);
    throw new Error(problem?.message || 'The file could not be made. Please try again.');
  }
  const url = URL.createObjectURL(await res.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

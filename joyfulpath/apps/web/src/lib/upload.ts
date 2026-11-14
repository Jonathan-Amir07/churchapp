import { apiClient } from '@/lib/apiClient';

/**
 * Uploads one file to the API, then attaches it to a lesson.
 * The API stores the file and returns a URL served only to signed-in users.
 */
export async function attachFileToLesson(lessonId: string, file: File) {
  const form = new FormData();
  form.append('file', file);
  const uploaded = await apiClient.post('/files/upload', undefined, { body: form });

  return apiClient.post(`/lessons/${lessonId}/attachments`, {
    fileName: uploaded.filename,
    fileUrl: uploaded.url,
    fileType: uploaded.type,
    fileSize: uploaded.size,
  });
}

export const APPLICATION_NAME_TOKEN = '%APPLICATION_NAME%';

export function replace_application_name_token(page_html: string, application_name: string): string {
  if (!page_html.includes(APPLICATION_NAME_TOKEN)) {
    throw new Error(`Page template does not contain ${APPLICATION_NAME_TOKEN}`);
  }
  return page_html.replaceAll(APPLICATION_NAME_TOKEN, () => application_name);
}

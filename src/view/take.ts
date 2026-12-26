// The badges to take: also read by the browser, which should not get all of Info with it.
/** What is copied, and shown before it is: for a page, or only the picture. */
export const TAKE = {
  html: (file: string) => `<a href="https://ex.st"><img src="https://ex.st/${file}" width="88" height="31" alt="ex.st"></a>`,
  link: (file: string) => `https://ex.st/${file}`,
};

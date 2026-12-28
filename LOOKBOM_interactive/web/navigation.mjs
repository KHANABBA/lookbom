/** Fixed same-origin destinations keep mobile sign-in on the mobile experience. */
export function signInURL(pathname='/') {
  const destination=pathname==='/mobile.html'?'/mobile.html#customer':'/#customer';
  return '/signin-with-chatgpt?return_to='+encodeURIComponent(destination);
}

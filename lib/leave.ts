/**
 * Gå til en side utenfor appen (Stripe, Apple, Google). På PC ligger appen i en ramme (PhoneOnDesktop), og slike sider
 * nekter å vises i en ramme, så hele vinduet må gå dit. Man kommer tilbake til appen i telefonen.
 */
export function leaveTo(url: string): void {
  (window.top ?? window).location.href = url;
}

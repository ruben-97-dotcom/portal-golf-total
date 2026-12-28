/**
 * Innlogging til GolfBox fra appen. De samme feltene og den samme adressen som Norges Golfforbunds egen innloggingsboks
 * (golfforbundet.no/ngfGolfbox), som klubbenes nettsider bruker. Skriptet derfra lastes aldri her: det ville fått tilgang til alt i appen.
 */
export const GOLFBOX = {
  login: "https://www.golfbox.no/login.asp",
  /** Siden man lander på. Uten den sender GolfBox alle videre til norskgolf.no. */
  start: "//www.golfbox.no/site/my_golfbox/myFrontPage.asp",
  forgot: "https://www.golfbox.no/setlanguage.asp?id=1044&rUrl=/portal/login/password.asp",
};

/**
 * Hvor GolfBox åpnes. Fra hjemskjermen gir samme vindu telefonens eget lag over appen, med «Ferdig» tilbake til Clubkey. I en vanlig
 * nettleser, og i telefonen på PC, er det en ny fane. Aldri i en ramme: der blokkerer telefonen innloggingen til GolfBox.
 */
export const golfBoxTarget = (o: { installed: boolean; framed: boolean }): "_self" | "_blank" => (o.installed && !o.framed ? "_self" : "_blank");

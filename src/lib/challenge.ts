export function validName(value: string) {
  return (
    /^[\p{L}\p{N}][\p{L}\p{N}\p{M} _.-]{0,15}$/u.test(value) &&
    !/(fuck|shit|bitch|cunt|nigg[ae]r?|asshole)/i.test(
      value.normalize("NFKC").replace(/[ _.-]/g, ""),
    )
  );
}
export function parseChallenge(query: string) {
  const params = new URLSearchParams(query);
  const rival = params.get("rival")?.trim() ?? "";
  const raw = params.get("target") ?? "";
  const target = Number(raw);
  if (
    !validName(rival) ||
    !/^\d+$/.test(raw) ||
    target < 1 ||
    target > 2147483647
  )
    return null;
  return { rival, target };
}
export function challengeLink(
  origin: string,
  nickname: string,
  distance: number,
) {
  const name = validName(nickname) ? nickname : "Runner";
  return (
    origin +
    "/?rival=" +
    encodeURIComponent(name) +
    "&target=" +
    Math.floor(distance)
  );
}

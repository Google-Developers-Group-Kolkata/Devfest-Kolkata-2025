// Display form of a name typed on a registration form.
//
// Names already in mixed case are left alone ("Rahul McDonald", "Anjali D'Souza").
// A name typed in ALL CAPS or all lowercase is title-cased, because that is
// almost always a keyboard habit rather than how the person writes it:
// "RAHUL SHARMA" / "rahul sharma" -> "Rahul Sharma". The capital goes after a
// space, hyphen, apostrophe or full stop, so "o'neil" -> "O'Neil" and
// "r.k. das" -> "R.K. Das".
export function tidyName(raw) {
    const name = String(raw ?? "").replace(/\s+/g, " ").trim();
    const hasLetters = name !== name.toUpperCase() || name !== name.toLowerCase();
    if (!hasLetters) return name;

    const shouting = name === name.toUpperCase();
    const whispering = name === name.toLowerCase();
    if (!shouting && !whispering) return name;

    return name
        .toLowerCase()
        .replace(/(^|[\s\-'’.])(\p{L})/gu, (_, sep, letter) => sep + letter.toUpperCase());
}

// A date input works with "YYYY-MM-DD" in the user's own time zone. toISOString()
// is in UTC, so slicing it could give the day before or after.
export function toDateInputValue(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// The API stores an exact time, but the user only picks a day. Today becomes the
// current time, so the newest application sorts first. Other days become noon,
// so a small change of time zone doesn't move them to another day.
export function toAppliedAt(dateInput: string, now = new Date()): string {
  if (dateInput === toDateInputValue(now)) {
    return now.toISOString();
  }
  // Without a zone at the end, this is read as local time.
  return new Date(`${dateInput}T12:00:00`).toISOString();
}

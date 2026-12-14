# Spec for Class Selection Dropdown

branch: claude/feature/class-selection-dropdown

## Summary

The page where the teacher enters their name gets a second field: a dropdown listing every class in the database. The teacher must provide both a name and a class before they can start scanning.

## Functional Requirements

- The name entry page shows a class dropdown alongside the existing name field.
- The dropdown is populated with all classes currently in the database, shown by class name. The list is not hardcoded.
- No class is preselected on first use. The dropdown shows a prompt such as "Select a class".
- The "Start scanning" button is enabled only when the name is not blank (whitespace alone counts as blank) and a class is selected.
- Submitting the form from the keyboard follows the same rule as the button.
- The selected class is remembered on the device, in the same way the name is today.
- A returning user who has a saved name but no saved class is shown the form, with the name prefilled, and must choose a class before scanning.
- When the user returns to the form from the scanning screen, both the name and class are prefilled with the current values.

## Possible Edge Cases

- The class list is still loading: the dropdown indicates this and the button stays disabled.
- The class list fails to load (offline or server error): the user sees a clear message and can retry. The button stays disabled.
- The database has no classes: the user is told that none are available, and the button stays disabled.
- The saved class no longer exists in the database: the selection is cleared and the user must choose again.
- Two classes share the same name: both are listed and remain separate selections.
- Class names are long or there are many classes: the dropdown stays usable on a phone screen.

## Acceptance Criteria

- Every class in the database appears exactly once in the dropdown.
- The button is disabled with only a name, with only a class, and with neither.
- The button is enabled once both are provided, and disabled again if either is cleared.
- After starting and then reloading the app, the user's name and class are still in effect.
- A user with only a saved name from the current version is asked to choose a class.
- Scanning and tardy mode behave as they do today.

## Open Questions

- Should the selected class affect scanning, for example by warning about or rejecting a student who belongs to a different class? This spec assumes it does not. Yes, the student scan should be rejected if the student is not part of the class selected.
- Should the selected class be sent or stored with each attendance record? This spec assumes it is not. No
- Should the scanning screen display the selected class next to the teacher's name? Yes
- Should classes be listed alphabetically? Alphabetical order is the suggested default. Yes
- If there is only one class, should it be selected automatically? No

## Testing Guidelines

Create a test file(s) in the ./test folder for the new feature, and create meaningful tests for the following cases, without going too heavy:

- The class list returns every class in the database.
- The class list is empty when there are no classes.
- The start button's enabled rule: name only, class only, neither, both, and a whitespace-only name.

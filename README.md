# openIMIS Frontend Public Works Programs module

Frontend for the `public_works_programs` backend module: daily work attendance
of beneficiaries enrolled in social protection projects (cash-for-work).

## Contributions

| Contribution point            | What                                                        |
|-------------------------------|-------------------------------------------------------------|
| `core.MainMenu`               | Top-level **Public Works** menu (`PublicWorksMainMenu`)     |
| `publicWorksPrograms.MainMenu`| Its items: `publicWorksPrograms.projects` (Projects), `publicWorksPrograms.createProject` (Create Project: pick the programme, then social_protection's project form opens; needs 209002 + 160003), `publicWorksPrograms.workAttendances` (Work Attendance), `publicWorksPrograms.recordAttendance` (Record Attendance). Other modules can contribute more items to this key. |
| `core.Router`                 | `publicWorksPrograms/projects`, `publicWorksPrograms/projects/new`, `publicWorksPrograms/workAttendances`, `publicWorksPrograms/workAttendances/workAttendance/:work_attendance_uuid?` |
| `project.TabPanel.label/panel`| "Attendance" tab on the social protection Project page      |
| `reducers`                    | `publicWorksPrograms`                                       |

The Projects page lists social protection projects across all programmes; opening one goes to
social protection's Project page (which requires the benefit plan update right, 160003).

If the menu is driven by a `fe-core` `menus` configuration, only menus listed there are shown: add
`PublicWorksMainMenu` with the submenu ids above (see `cypress/fixtures/menu-config-sp.json`
in the distribution).

Translation keys are namespaced under `publicWorksPrograms` in `src/translations/en.json`; openIMIS
translations share one global dictionary, so un-namespaced keys override other modules' labels.

## Published refs

* `publicWorksPrograms.route.workAttendances`, `publicWorksPrograms.route.workAttendance`
* `publicWorksPrograms.WorkAttendanceSearcher` (prop `projectId` scopes it to a project)
* `publicWorksPrograms.ProjectPicker` (defaults to `IN_PROGRESS` projects; `status={null}` for all)
* `publicWorksPrograms.ProjectWorkerPicker` (active beneficiaries of `projectId`)
* `publicWorksPrograms.WorkAttendanceStatusPicker`

## Rights

| Right  | Constant                        |
|--------|---------------------------------|
| 215001 | `RIGHT_WORK_ATTENDANCE_SEARCH`  |
| 215002 | `RIGHT_WORK_ATTENDANCE_CREATE`  |
| 215003 | `RIGHT_WORK_ATTENDANCE_UPDATE`  |
| 215004 | `RIGHT_WORK_ATTENDANCE_DELETE`  |
| 209001 | `RIGHT_PROJECT_SEARCH` (social_protection, Projects menu item) |
| 215014 | `RIGHT_PWP_LSP_CAPTURE` (LSPs record attendance on their subprojects) |
| 215018 | `RIGHT_PWP_CMC_LSP_MANAGE` (committees and LSPs) |
| 215019 | `RIGHT_PWP_PROGRESS` (site photos, progress updates) |
| 215020 | `RIGHT_PWP_COMPLETION` (completion reports) |
| 215025 | `RIGHT_PWP_CERTIFICATE` (issue, print and cancel completion certificates) |

The worker picker queries `beneficiary`, so recording attendance also needs the
social protection beneficiary search right (170001).

## Development

```bash
npm install --legacy-peer-deps
npm run build   # or: npm start (watch)
npm run lint
```

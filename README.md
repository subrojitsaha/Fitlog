# Fitlog

A personal food, macro and step tracker, built as a web app that lives on the iPhone Home Screen.

**Live app:** https://subrojitsaha.github.io/Fitlog/ (open it in Safari, then Share > Add to Home Screen)

<p>
  <img src="screenshots/home.png" width="200" alt="Home: calories, macros and meals for today">
  <img src="screenshots/home-dark.png" width="200" alt="Home in dark mode">
  <img src="screenshots/diary.png" width="200" alt="Diary for one day">
  <img src="screenshots/nutrients.png" width="200" alt="Nutrients for one day">
  <img src="screenshots/add-food.png" width="200" alt="Adding a food to a meal">
</p>

## What it does

- Logs breakfast, lunch, dinner and snacks, with calories, protein, carbs, fats and micronutrients.
- Saves My foods and My meals. Logging a meal splits it into its foods so each amount can be edited.
- Pulls foods, meals and diary entries from a Google Sheet, so new foods can be added without typing them in the app.
- Reads daily steps from Apple Health through an iOS Shortcut, and adds the calories burned to the day's target.
- Tracks a logging streak.
- Food search covers custom foods, IFCT 2017 (Indian ingredients), Open Food Facts and USDA.

The diary is stored on the phone in IndexedDB, with no account and no backend of its own. The optional food sheet and steps sync go through your own Google Sheet, which has to be readable by link.

## Repo layout

| Folder | What's in it |
|---|---|
| `app/` | Source: Vite, React 19, TypeScript, Dexie, vite-plugin-pwa |
| `docs/` | The built app that GitHub Pages serves. Don't edit it by hand. |
| `screenshots/` | Images for this README |
| `SETUP.md` | How to run your own copy: Pages, the food sheet, and the steps Shortcut |
| `fitlog-sheet-template.xlsx` | Empty food sheet to upload to Google Drive |

## Develop

```sh
cd app
npm install
npm run dev      # local dev server
npm run build    # builds into ../docs; commit docs/ to deploy
```

Pushing `docs/` redeploys GitHub Pages, and the installed app updates itself the next time it opens.

## License

The code is under the [MIT license](LICENSE). The food data from IFCT, Open Food Facts and USDA keeps its own terms.

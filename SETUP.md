# Set up your own Fitlog

Fitlog is a food, macro and step tracker that runs as a web app on your iPhone Home Screen. This guide gets you your own copy, with your own data. It costs nothing, and you don't need a Mac or a paid Apple developer account.

**You need:** an iPhone, a GitHub account, a Google account, and a computer for steps 1, 3 and 5.

| Step | What you get |
|---|---|
| 1. Copy the app | Your own link to Fitlog |
| 2. Add it to your iPhone | An app icon on your Home Screen |
| 3. Make your food sheet | A place for your foods that the app reads |
| 4. Add foods from photos | Foods without typing out the label |
| 5. Connect your steps (optional) | Steps from Apple Health |

You can stop after step 2 and add foods by hand. Steps 3 to 5 are extras.

## 1. Copy the app

1. Open https://github.com/subrojitsaha/Fitlog and click **Fork**, then **Create fork**.
2. In your fork, open **Settings > Pages**.
3. Under **Build and deployment**, set Source to **Deploy from a branch**. Pick the only branch in the list and the folder `/docs`, then **Save**.
4. Wait about a minute and refresh the page. Your link appears at the top: `https://YOUR-USERNAME.github.io/Fitlog/`. Type the capital F, because the link is case-sensitive.

Decide on the repo name before step 2. The link comes from that name, and your iPhone treats a new link as a new, empty app.

## 2. Add it to your iPhone

1. Open your link in **Safari**.
2. Tap **Share > Add to Home Screen > Add**.
3. From now on, open Fitlog from that icon. The icon and Safari keep separate data.

What you type into the app is stored on your phone only. Use **Settings > Backup > Save a backup** now and then, and always before you delete the icon or change the link.

## 3. Make your food sheet

1. Download [fitlog-sheet-template.xlsx](https://github.com/subrojitsaha/Fitlog/raw/HEAD/fitlog-sheet-template.xlsx).
2. Upload it to [Google Drive](https://drive.google.com), open it, and choose **File > Save as Google Sheets**. Use that new copy from here on.
3. Click **Share** and set General access to **Anyone with the link**, role **Viewer**. The app reads the sheet without signing in, so it needs this.
4. In Fitlog, open **Settings > Food sheet**, paste the sheet link and tap **Save and connect**. The example food, Banana, should show up under Saved > My foods. You can delete its row afterwards.

Anyone who has the sheet link can read what's in the sheet, so keep the link private and don't put it in your repo.

The sheet has four tabs. Keep their names and the first row as they are.

| Tab | One row is | Columns |
|---|---|---|
| **Foods** | A food, with values per 100 g | Name, Brand, Serving label, Serving g, calories, macros, vitamins and minerals, Notes, Category, My foods |
| **Log** | Something you ate | ID, Date, Meal, Food, Brand, Amount, Unit, Notes |
| **Meals** | One ingredient of a saved meal | Meal, Food, Brand, Amount, Unit, Servings, Notes |
| **Steps** | A day | Date, Steps, Active |

- **My foods:** `Yes` shows the food in your list. `No` keeps it for diary entries only.
- **Log:** Date is `YYYY-MM-DD`. Meal is Breakfast, Lunch, Dinner or Snacks. Unit is `g` or the food's serving label. Give every row its own ID.
- **Names must match.** A food in Log or Meals has to be in Foods with the same name and brand.
- Leave a cell empty when the label doesn't list that value.

The app checks the sheet every 15 seconds while it's open.

## 4. Add foods from photos

Send a photo of the nutrition label to Claude, or any AI chat that can read images, with this message:

```text
Read this nutrition label and give me one tab-separated row that I can paste into a spreadsheet.
Convert every value to per 100 g. Leave a value empty if the label doesn't show it. Don't guess.
The whole pack weighs ___ g.

Columns, in this order:
Name, Brand, Serving label, Serving g, Calories kcal, Protein g, Carbs g, Fat g, Fibre g, Sugar g,
Saturated fat g, Trans fat g, Cholesterol mg, Sodium mg, Potassium mg, Calcium mg, Iron mg,
Magnesium mg, Zinc mg, Phosphorus mg, Vitamin A ug, Vitamin C mg, Vitamin D ug, Vitamin E mg,
Vitamin B6 mg, Vitamin B12 ug, Folate ug, Notes, Category, My foods

Use "1 pack" as the serving label, the pack weight as Serving g, and Yes for My foods.
```

Paste the row into the next empty line of the **Foods** tab and check the numbers against the label. If your AI chat is connected to Google Sheets, it can add the row for you.

## 5. Connect your steps (optional)

A web app can't read Apple Health. A small script in your sheet receives the steps, and an iPhone Shortcut sends them.

**The script, on a computer:**

1. In your food sheet, open **Extensions > Apps Script** and delete what's there.
2. Copy the script from Fitlog, under **Settings > Steps from Apple Health > Copy script**. Paste it in and save.
3. If you don't live in India, change `Asia/Kolkata` in the script to your own time zone, for example `Europe/London`.
4. Click **Deploy > New deployment**, then the gear icon, then **Web app**. Set Execute as to **Me** and Who has access to **Anyone**. Deploy, allow access, and copy the Web app URL. It ends in `/exec`.
5. Open that URL in a browser with `?steps=123` added to the end. It should say "Added". Then delete that row from the Steps tab.

Keep this URL private too. Anyone who has it can write steps to your sheet.

**The Shortcut, in the iPhone Shortcuts app:**

1. Make a new shortcut called **Fitlog steps**.
2. Add **Find Health Samples**: Type is Steps, Start Date is Today.
3. Add **Calculate Statistics**: Sum of Health Samples.
4. Add **Format Date**: Current Date, custom format `yyyy-MM-dd`.
5. Add **Get Contents of URL**: your `/exec` URL, then `?steps=`, the Sum, `&date=`, and the Formatted Date.
6. Run it once and allow access to Health.

**Make it automatic:** open **Automation > New > Time of Day**, pick a time, choose **Fitlog steps** and set it to **Run Immediately**. Add two or three times a day. A run can be skipped while the phone is locked. The next one catches up, because it always sends the day's total.

Fitlog estimates burned calories from your steps. To send the real number from Apple Health instead, find Active Energy samples the same way, take the Sum, and add `&active=` and that Sum to the URL. Burned calories are added to your daily target. Change how much under **Settings > Burned calories**.

## If something doesn't work

| What you see | Try this |
|---|---|
| The link shows a 404 | Wait a minute, check the capital F, and check that Pages uses the `/docs` folder |
| "Got a sign-in page instead of data" | Set the sheet to **Anyone with the link** |
| A Log row doesn't show up | Check that the food's name and brand match the Foods tab, and that the date is `YYYY-MM-DD` |
| Steps don't arrive | Open the script URL with `?steps=123`. If it asks you to sign in, set access to **Anyone** and deploy again |
| The app is empty after a change | You're probably on a new icon or link. Use **Settings > Backup > Restore from a file** |

## Food data

- Your own foods and meals come first.
- IFCT 2017 (Indian Food Composition Tables): 542 raw ingredients, included in the app and available offline. It has no cooked dishes, so build those under **Saved > My meals**.
- Open Food Facts and USDA FoodData Central are searched online. USDA uses a shared demo key with an hourly limit.

## Changing the code

```sh
cd app
npm install
npm run dev      # run it locally
npm run build    # writes ../docs; commit and push docs/ to update your app
```

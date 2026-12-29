export const loginPage = (failed) => `<!DOCTYPE html>
<html lang="de">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f5fbf6" media="(prefers-color-scheme: light)">
  <meta name="theme-color" content="#0f1512" media="(prefers-color-scheme: dark)">
  <title>Anmelden · Dreicount</title>
  <link rel="stylesheet" href="/style.css">
</head>
<body>
  <main class="login">
    <span class="brand-mark" aria-hidden="true">÷</span>
    <h1>Dreicount</h1>
    <p>Bitte gib dein Zugangspasswort ein, um fortzufahren.</p>
    <form method="post">
      <div class="text-field">
        <input id="password" name="password" type="password" autocomplete="current-password" autofocus required>
        <label for="password">Passwort</label>
      </div>
      ${failed ? '<p class="form-error" role="alert">Falsches Passwort.</p>' : ''}
      <button class="button filled" type="submit">Anmelden</button>
    </form>
  </main>
</body>
</html>`;

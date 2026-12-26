const form = document.querySelector('#contact-form');
const {email, verify} = form.elements;
const submit = form.querySelector('button');
const statusLine = form.querySelector('[role=status]');
form.addEventListener('input', () => verify.setCustomValidity(''));
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  if (email.value.slice(0, 2) !== verify.value) {
    verify.setCustomValidity('Sláðu inn fyrstu tvo stafina í netfanginu þínu.');
    verify.reportValidity();
    return;
  }
  submit.disabled = true;
  statusLine.textContent = 'Sendi skilaboð…';
  try {
    const response = await fetch(form.action, {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(Object.fromEntries(new FormData(form)))
    });
    if (!response.ok || (await response.json()).result !== 'submitted') throw Error();
    statusLine.textContent = 'Takk fyrir að hafa samband. Skilaboðin hafa verið send til vinnslu.';
    form.reset();
  } catch {
    statusLine.textContent = 'Ekki tókst að staðfesta sendingu. Skilaboðin eru enn í reitnum. Þú getur afritað þau og sent á info@uppvis.is.';
  } finally {
    submit.disabled = false;
  }
});

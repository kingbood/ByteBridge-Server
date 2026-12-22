// Runs in the disposable Pages preview owned by check-tester-landing-browser.
// Never point a publishing test at a user's profile or a remote host.
const assert=require("node:assert/strict");
const path=require("node:path");

module.exports=async function checkNewListing(page,base,shots){
  assert(new URL(base).hostname==="127.0.0.1"&&base.endsWith("/ByteBridge/"));
  await page.setViewportSize({width:1366,height:850});
  await page.goto(base+"#sell");
  const button=text=>page.getByRole("button",{name:text,exact:true});
  const form=page.locator("form.panel");
  const choose=form.getByLabel("Состояние товара");
  const category=form.getByLabel("Категория");
  const model=form.getByLabel("Бренд и модель");
  async function checkFieldOrder(){
    const labels=await model.evaluate(el=>{
      const current=el.closest("label");
      return [current.previousElementSibling,current,current.nextElementSibling].map(label=>label?.firstChild?.textContent.trim());
    });
    assert.deepEqual(labels,["Категория","Бренд и модель","Состояние товара"]);
    const catBox=await category.boundingBox(), modelBox=await model.boundingBox(), conditionBox=await choose.boundingBox();
    assert(modelBox.y>=catBox.y+catBox.height,"Модель отображается под категорией");
    assert(conditionBox.y>=modelBox.y+modelBox.height,"Состояние товара отображается под моделью");
  }
  await choose.waitFor();
  await checkFieldOrder();
  assert.equal(await choose.inputValue(),"Б/у");
  await category.selectOption("gpu");
  await button("Проверить комплектующее").waitFor();
  await choose.selectOption("Как новое");
  await checkFieldOrder();
  assert(await button("Проверить комплектующее").isVisible());
  await choose.selectOption("Новое");
  await checkFieldOrder();
  for(const kind of ["case","laptop","cpu","gpu"]){
    await category.selectOption(kind);
    await checkFieldOrder();
    assert.equal(await form.locator("[value=test-laptop],[value=test-hardware],[value=download-client]").count(),0);
    assert(await button("Перейти к публикации").isVisible());
  }
  const name="Видеокарта в заводской упаковке";
  await model.fill(name);
  await form.locator('input[type=number]').fill("12500");
  const city=form.getByPlaceholder("Введите город");
  await city.fill("Москва");
  await city.press("Enter");
  if(shots)await page.screenshot({path:path.join(shots,"new-item-form.png"),fullPage:true});
  await button("Перейти к публикации").click();
  const publish=button("Опубликовать объявление");
  await publish.waitFor();
  assert.equal(await page.locator(".passport,.bb-pass-jump,.bb-read-guide,.bb-letter").count(),0);
  assert.match(await page.innerText(".buybox .bb-new-note"),/Новое со слов продавца · Не проверено/);
  const url=page.url();
  await publish.click();
  await page.waitForURL(base+"#seller");
  const card=page.locator(".card").filter({hasText:name});
  assert.equal(await card.locator(".bb-letter").count(),0);
  assert.match(await card.innerText(),/Не проверено/);
  await page.goto(url);
  await button("Изменить объявление").click();
  await checkFieldOrder();
  await choose.selectOption("Б/у");
  await checkFieldOrder();
  await button("Сохранить изменения").click();
  await page.waitForURL(url);
  await page.locator(".buybox").waitFor();
  assert.equal(await publish.count(),0);
  assert.equal(await page.locator(".bb-new-item").count(),0);
  await button("Изменить объявление").click();
  await choose.selectOption("Новое");
  await checkFieldOrder();
  await button("Сохранить изменения").click();
  await publish.click();
  await page.waitForURL(base+"#seller");
  await page.goto(url);
  await button("Создать демозаказ без проверки").waitFor();
  if(shots)await page.screenshot({path:path.join(shots,"new-item-listing.png"),fullPage:true});
  await button("Создать демозаказ без проверки").click();
  await page.waitForURL(base+"#orders");
  await button("Перейти к заказу "+name).click();
  await button("Подтвердить получение").click();
  await button("Завершить заказ без проверки").click();
  await page.getByText("Подтверждено",{exact:true}).first().waitFor();
  assert.equal(await page.locator(".bb-letter,.passport").count(),0);
  console.log("New item, condition reassignment, explicit acceptance and used-item gate OK");
};

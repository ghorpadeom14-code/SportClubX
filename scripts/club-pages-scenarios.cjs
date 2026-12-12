module.exports = async ({assert,evaluate,viewport,goto,media,waitFor,errors,apiRequests}) => {
  await media('light','reduce');
  for (const [width,height] of [[375,812],[1440,950]]) {
    await viewport(width,height);
    for (const [path,title] of [['/memberships','MEMBERSHIPS'],['/events','EVENTS'],['/about','ABOUT SPORTCLUBX'],['/contact','CONTACT']]) {
      await goto(path,title);
      assert.equal(await evaluate('document.documentElement.scrollWidth <= innerWidth'),true,path);
      assert.equal(await evaluate('!!document.querySelector("header a[href=\\"/super-admin\\"]")'),false);
    }
  }
  await evaluate('document.querySelector("form button").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.querySelectorAll("main [aria-invalid=true]").length'),3));
  await evaluate('document.querySelector("scx-theme-control > button").click()');
  await waitFor(async()=>assert.ok(await evaluate('!!document.querySelector("scx-theme-control [popover]:popover-open")')));
  await evaluate('document.querySelector("scx-theme-control [popover] button[value=dark]").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark'));
  await evaluate('document.querySelector(".desktop-nav a[href=\\"/memberships\\"]").click()');
  await waitFor(async()=>assert.ok(await evaluate('!!document.querySelector("scx-membership-card")')));
  assert.equal(await evaluate('document.documentElement.dataset.theme'),'dark');
  assert.deepEqual(apiRequests,[]);
  assert.deepEqual(errors,[]);
  console.log('Chrome passed four pages at 375 and 1440px, route navigation, contact validation, theme persistence and preview request isolation.');
};

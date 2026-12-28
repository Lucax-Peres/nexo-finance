import { test, expect, request as requestFactory } from "@playwright/test";
const origin = "http://127.0.0.1:3001";
test("API: autenticação, privacidade, persistência, deduplicação e logout reais", async ({
  request,
}) => {
  expect((await request.get("/api/finance")).status()).toBe(401);
  const a = await requestFactory.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Origin: origin },
  });
  const b = await requestFactory.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Origin: origin },
  });
  const signIn = async (client: typeof a, email: string) => {
    const res = await client.post("/api/auth/sign-in/email", {
      data: { email, password: "TestOnly-Long-Password-2026" },
    });
    expect(res.status(), await res.text()).toBe(200);
  };
  await signIn(a, "test-a@example.test");
  await signIn(b, "test-b@example.test");
  const tx = {
    id: "api-private",
    date: "2026-10-23",
    description: "Somente A · API",
    amount: -12345,
    category: "food",
    owner: "me",
    account: "API testes",
    externalId: "api-001",
  };
  const added = await a.post("/api/finance", {
    data: {
      action: "transactions",
      transactions: [
        tx,
        {
          ...tx,
          id: "api-shared",
          owner: "shared",
          description: "Casa · API",
          externalId: "api-002",
        },
      ],
    },
  });
  expect(added.status(), await added.text()).toBe(200);
  expect((await added.json()).inserted).toBe(2);
  const readA = await (await a.get("/api/finance")).json(),
    readB = await (await b.get("/api/finance")).json();
  expect(readA.transactions).toHaveLength(2);
  expect(readB.transactions).toHaveLength(1);
  expect(readB.transactions[0].description).toBe("Casa · API");
  const personal = readA.transactions.find(
    (t: { owner: string }) => t.owner === "me",
  );
  await b.post("/api/finance", { data: { action: "delete", id: personal.id } });
  expect(
    (await (await a.get("/api/finance")).json()).transactions,
  ).toHaveLength(2);
  const duplicate = await a.post("/api/finance", {
    data: { action: "transactions", transactions: [tx] },
  });
  expect((await duplicate.json()).inserted).toBe(0);
  const changeOwner = (client: typeof a, owner: string) =>
    client.post("/api/finance", {
      data: { action: "visibility", id: personal.id, owner },
    });
  const visibleToB = async () =>
    (await (await b.get("/api/finance")).json()).transactions.length;
  expect((await changeOwner(b, "shared")).status()).toBe(404);
  expect(await visibleToB()).toBe(1);
  expect((await changeOwner(a, "partner")).status()).toBe(400);
  const madeShared = await changeOwner(a, "shared");
  expect(madeShared.status(), await madeShared.text()).toBe(200);
  expect(await visibleToB()).toBe(2);
  const madePersonal = await changeOwner(a, "me");
  expect(madePersonal.status(), await madePersonal.text()).toBe(200);
  expect(await visibleToB()).toBe(1);
  // Editing changes the entry but keeps its import identity: re-importing the original is still a duplicate.
  const edit = (client: typeof a, changes: Record<string, unknown>) =>
    client.post("/api/finance", {
      data: { action: "edit", id: personal.id, changes },
    });
  const original = {
      description: tx.description,
      amount: tx.amount,
      date: tx.date,
      category: tx.category,
      owner: "me",
    },
    changed = {
      description: "Somente A · editado",
      amount: -15000,
      date: "2026-10-24",
      category: "shopping",
      owner: "me",
    };
  expect((await edit(b, changed)).status()).toBe(404);
  const edited = await edit(a, changed);
  expect(edited.status(), await edited.text()).toBe(200);
  expect(
    (await edited.json()).state.transactions.find(
      (t: { id: string }) => t.id === personal.id,
    ),
  ).toMatchObject({ ...changed, externalId: "api-001" });
  expect(
    (
      await (
        await a.post("/api/finance", {
          data: { action: "transactions", transactions: [tx] },
        })
      ).json()
    ).inserted,
  ).toBe(0);
  for (const bad of [
    { ...changed, category: "nao-existe" },
    { ...changed, description: "" },
    { ...changed, owner: "partner" },
    { ...changed, date: "2026-02-31" },
  ])
    expect((await edit(a, bad)).status()).toBe(400);
  const editedShared = await edit(a, { ...changed, owner: "shared" });
  expect(editedShared.status(), await editedShared.text()).toBe(200);
  expect(await visibleToB()).toBe(2);
  const restoredEdit = await edit(a, original);
  expect(restoredEdit.status(), await restoredEdit.text()).toBe(200);
  expect(await visibleToB()).toBe(1);

  // Push registration: only real push services, per member, removable only by its owner.
  expect((await request.get("/api/push")).status()).toBe(401);
  const device = {
    endpoint: "https://fcm.googleapis.com/fcm/send/nexo-teste-api",
    keys: { p256dh: "BTeste", auth: "segredo" },
  };
  const pushState = async (client: typeof a) =>
    (
      await client.get(
        `/api/push?endpoint=${encodeURIComponent(device.endpoint)}`,
      )
    ).json();
  expect((await pushState(a)).enabled).toBe(true);
  expect(
    (
      await a.post("/api/push", {
        data: {
          subscription: { ...device, endpoint: "https://evil.example/push" },
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/push", { data: { subscription: device } })
    ).status(),
  ).toBe(403);
  const registered = await a.post("/api/push", {
    data: { subscription: device },
  });
  expect(registered.status(), await registered.text()).toBe(200);
  expect((await pushState(a)).subscribed).toBe(true);
  expect((await pushState(b)).subscribed).toBe(false);
  await b.delete("/api/push", { data: { endpoint: device.endpoint } });
  expect((await pushState(a)).subscribed).toBe(true);
  await a.delete("/api/push", { data: { endpoint: device.endpoint } });
  expect((await pushState(a)).subscribed).toBe(false);
  // Profile photo: real image bytes only, visible to the household, removable.
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
    "base64",
  );
  expect(
    (
      await a.post("/api/profile", {
        data: {
          image: `data:image/png;base64,${Buffer.from("<svg/>").toString("base64")}`,
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/profile", {
        data: { image: `data:image/png;base64,${png.toString("base64")}` },
      })
    ).status(),
  ).toBe(403);
  const uploaded = await a.post("/api/profile", {
    data: { image: `data:image/png;base64,${png.toString("base64")}` },
  });
  expect(uploaded.status(), await uploaded.text()).toBe(200);
  const photoUrl = (await uploaded.json()).url as string;
  expect(photoUrl).toMatch(/^\/api\/profile\?photo=/);
  expect((await (await a.get("/api/profile")).json()).url).toBe(photoUrl);
  const servedToPartner = await b.get(photoUrl);
  expect(servedToPartner.status()).toBe(200);
  expect(servedToPartner.headers()["content-type"]).toBe("image/png");
  expect(Buffer.from(await servedToPartner.body()).equals(png)).toBe(true);
  expect((await request.get(photoUrl)).status()).toBe(401);
  expect((await a.delete("/api/profile")).status()).toBe(200);
  expect((await b.get(photoUrl)).status()).toBe(404);
  const pushTest = () => a.post("/api/push", { data: { test: true } });
  const firstTest = await pushTest();
  expect(firstTest.status(), await firstTest.text()).toBe(200);
  expect((await firstTest.json()).sent).toBe(0);
  expect((await pushTest()).status()).toBe(429);
  const settings = await a.post("/api/finance", {
    data: { action: "budget", category: "food", amount: 50000 },
  });
  expect(settings.status()).toBe(200);
  expect((await (await b.get("/api/finance")).json()).budgets.food).toBe(50000);
  const scheduled = {
    incomes: [0, 0],
    goals: [],
    bills: [],
    cards: [],
    payments: [
      {
        id: "ipva",
        name: "IPVA · API",
        amount: 85000,
        date: "2027-01-15",
        paid: false,
      },
    ],
  };
  const planned = await a.post("/api/finance", {
    data: { action: "planning", planning: scheduled },
  });
  expect(planned.status(), await planned.text()).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).planning.payments,
  ).toEqual(scheduled.payments);
  for (const payments of [
    [{ ...scheduled.payments[0], date: "2027-02-31" }],
    [{ ...scheduled.payments[0], amount: 0 }],
  ])
    expect(
      (
        await a.post("/api/finance", {
          data: { action: "planning", planning: { ...scheduled, payments } },
        })
      ).status(),
    ).toBe(400);
  // Paying from the calendar records a shared expense both members see; unpaying removes it.
  const payIpva = (paid: boolean, record = true) =>
    a.post("/api/finance", {
      data: {
        action: "calendarPaid",
        kind: "payment",
        id: "ipva",
        date: "2027-01-15",
        paid,
        record,
      },
    });
  const paidIpva = await payIpva(true);
  expect(paidIpva.status(), await paidIpva.text()).toBe(200);
  const ipvaEntry = (
    await (await b.get("/api/finance")).json()
  ).transactions.find((t: { externalId?: string }) =>
    t.externalId?.startsWith("calendar:payment:ipva:"),
  );
  expect(ipvaEntry).toMatchObject({
    description: "IPVA · API",
    amount: -85000,
    owner: "shared",
  });
  expect(
    (await (await b.get("/api/finance")).json()).planning.payments[0].paid,
  ).toBe(true);
  expect((await payIpva(false)).status()).toBe(200);
  const afterUnpay = await (await b.get("/api/finance")).json();
  expect(afterUnpay.planning.payments[0].paid).toBe(false);
  expect(
    afterUnpay.transactions.some((t: { id: string }) => t.id === ipvaEntry.id),
  ).toBe(false);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "calendarPaid",
          kind: "payment",
          id: "nao-existe",
          date: "2027-01-15",
          paid: true,
          record: true,
        },
      })
    ).status(),
  ).toBe(404);
  // Expected income: receiving it from the calendar records a shared income both
  // members see; unmarking removes it. Never more than its own entry.
  const withInflow = {
    ...scheduled,
    inflows: [
      {
        id: "bonus",
        name: "Bônus · API",
        amount: 120000,
        date: "2027-01-20",
        repeat: "once",
        received: [],
      },
    ],
  };
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "planning", planning: withInflow },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "planning",
          planning: {
            ...withInflow,
            inflows: [{ ...withInflow.inflows[0], amount: 0 }],
          },
        },
      })
    ).status(),
  ).toBe(400);
  const receiveBonus = (paid: boolean) =>
    a.post("/api/finance", {
      data: {
        action: "calendarPaid",
        kind: "inflow",
        id: "bonus",
        date: "2027-01-20",
        paid,
        record: true,
      },
    });
  expect((await receiveBonus(true)).status()).toBe(200);
  const afterBonus = await (await b.get("/api/finance")).json();
  const bonus = afterBonus.transactions.find((t: { externalId?: string }) =>
    t.externalId?.startsWith("calendar:inflow:bonus:2027-01:"),
  );
  expect(bonus).toMatchObject({
    description: "Bônus · API",
    amount: 120000,
    kind: "income",
    owner: "shared",
  });
  expect(afterBonus.planning.inflows[0].received).toEqual(["2027-01"]);
  expect((await receiveBonus(false)).status()).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).transactions.some(
      (t: { id: string }) => t.id === bonus.id,
    ),
  ).toBe(false);
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "planning", planning: scheduled },
      })
    ).status(),
  ).toBe(200);
  // Recurring bills: type and category are kept; removing needs its own action
  // (saving the planning never drops bills another member may rely on).
  const withBills = {
    ...scheduled,
    bills: [
      {
        id: "stream",
        name: "Streaming · API",
        amount: 5590,
        day: 10,
        paidMonths: [],
        type: "subscription",
        category: "leisure",
      },
    ],
  };
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "planning", planning: withBills },
      })
    ).status(),
  ).toBe(200);
  expect((await (await b.get("/api/finance")).json()).planning.bills).toEqual(
    withBills.bills,
  );
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "planning", planning: scheduled },
      })
    ).status(),
  ).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).planning.bills,
  ).toHaveLength(1);
  expect(
    (
      await b.post("/api/finance", {
        data: { action: "removeBill", id: "stream" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (await (await a.get("/api/finance")).json()).planning.bills,
  ).toHaveLength(0);
  expect(
    (
      await b.post("/api/finance", {
        data: { action: "removeBill", id: "stream" },
      })
    ).status(),
  ).toBe(404);
  const personalPlan = {
    income: 650000,
    split: { needs: 60, wants: 25, savings: 15 },
    categories: { leisure: "needs" },
    includeShared: true,
  };
  const historyBefore = (await (await a.get("/api/history")).json()).events
    .length;
  const savedBudget = await a.post("/api/finance", {
    data: { action: "personalBudget", budget: personalPlan },
  });
  expect(savedBudget.status(), await savedBudget.text()).toBe(200);
  expect((await savedBudget.json()).state.personalBudget).toEqual(personalPlan);
  expect((await (await a.get("/api/finance")).json()).personalBudget).toEqual(
    personalPlan,
  );
  const partnerView = await (await b.get("/api/finance")).json();
  expect(partnerView.personalBudget).toBeUndefined();
  expect(JSON.stringify(partnerView)).not.toContain("650000");
  expect((await (await a.get("/api/history")).json()).events.length).toBe(
    historyBefore,
  );
  for (const budget of [
    { ...personalPlan, split: { needs: 50, wants: 30, savings: 10 } },
    { ...personalPlan, income: -1 },
  ])
    expect(
      (
        await a.post("/api/finance", {
          data: { action: "personalBudget", budget },
        })
      ).status(),
    ).toBe(400);
  const transactionsBeforeReset = (await (await a.get("/api/finance")).json())
    .transactions;
  const reset = await a.post("/api/finance", {
    data: { action: "resetBudgets" },
  });
  expect(reset.status(), await reset.text()).toBe(200);
  const afterReset = await (await b.get("/api/finance")).json();
  expect(afterReset.budgets).toEqual({});
  expect((await (await a.get("/api/finance")).json()).transactions).toEqual(
    transactionsBeforeReset,
  );
  const resetEntry = (await (await a.get("/api/history")).json()).events.find(
    (e: { action: string }) => e.action === "resetBudgets",
  );
  const undoReset = await a.post("/api/finance", {
    data: { action: "undoHistory", id: resetEntry.id },
  });
  expect(undoReset.status(), await undoReset.text()).toBe(200);
  expect((await (await b.get("/api/finance")).json()).budgets.food).toBe(50000);
  expect(
    (
      await a.post("/api/finance", {
        headers: { Origin: "https://evil.example" },
        data: { action: "delete", id: personal.id },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "transactions",
          transactions: [{ ...tx, owner: "partner" }],
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "transactions",
          transactions: [{ ...tx, date: "2026-02-31" }],
        },
      })
    ).status(),
  ).toBe(400);
  expect(
    (
      await a.post("/api/auth/sign-up/email", {
        data: {
          email: "third@example.test",
          password: "Third-long-password-123",
          name: "Third",
        },
      })
    ).ok(),
  ).toBeFalsy();
  const cookies = await a.storageState();
  expect(cookies.cookies.some((c) => c.httpOnly)).toBeTruthy();
  for (const transaction of readA.transactions)
    await a.post("/api/finance", {
      data: { action: "delete", id: transaction.id },
    });
  // Undo and bulk edits cannot expose or alter another member's personal row.
  await b.post("/api/finance", {
    data: { action: "restore", id: personal.id },
  });
  expect(
    (await (await a.get("/api/finance")).json()).transactions,
  ).toHaveLength(0);
  await a.post("/api/finance", {
    data: { action: "restore", id: personal.id },
  });
  await b.post("/api/finance", {
    data: {
      action: "bulk",
      ids: [personal.id],
      category: "shopping",
      kind: "transfer",
    },
  });
  expect(
    (await (await a.get("/api/finance")).json()).transactions[0].category,
  ).toBe("food");
  const bulk = await a.post("/api/finance", {
    data: {
      action: "bulk",
      ids: [personal.id],
      category: "shopping",
      kind: "transfer",
      keyword: "exemplo",
    },
  });
  expect(bulk.status()).toBe(200);
  expect((await bulk.json()).state.transactions[0].kind).toBe("transfer");
  const backup = await (await a.get("/api/finance")).json();
  const restored = await a.post("/api/finance", {
    data: { action: "backup", state: backup },
  });
  expect(restored.status(), await restored.text()).toBe(200);
  expect((await restored.json()).inserted).toBe(0);
  expect(
    (await (await b.get("/api/finance")).json()).transactions,
  ).toHaveLength(0);
  await a.post("/api/finance", { data: { action: "delete", id: personal.id } });
  const pairResult = await a.post("/api/finance", {
    data: {
      action: "transactions",
      transactions: [
        {
          ...tx,
          id: "pair-out",
          externalId: "transfer-out",
          date: "2026-11-03",
          description: "Transferência própria",
          account: "Conta A",
          amount: -20000,
        },
        {
          ...tx,
          id: "pair-in",
          externalId: "transfer-in",
          date: "2026-11-03",
          description: "Transferência própria",
          account: "Conta B",
          amount: 20000,
        },
      ],
    },
  });
  expect(pairResult.status(), await pairResult.text()).toBe(200);
  const pairState = (await pairResult.json()).state,
    pairOut = pairState.transactions.find(
      (t: { amount: number }) => t.amount < 0,
    ),
    pairIn = pairState.transactions.find(
      (t: { amount: number }) => t.amount > 0,
    );
  const reconciled = await a.post("/api/finance", {
    data: { action: "reconcile", outgoing: pairOut.id, incoming: pairIn.id },
  });
  expect(reconciled.status(), await reconciled.text()).toBe(200);
  expect(
    (await reconciled.json()).state.transactions.every(
      (t: { kind: string }) => t.kind === "transfer",
    ),
  ).toBe(true);
  const history = (await (await a.get("/api/history")).json()).events,
    entry = history.find((e: { action: string }) => e.action === "reconcile");
  expect(entry).toBeTruthy();
  expect(
    (await (await b.get("/api/history")).json()).events.some(
      (e: { id: string }) => e.id === entry.id,
    ),
  ).toBe(false);
  expect(
    (
      await b.post("/api/finance", {
        data: { action: "undoHistory", id: entry.id },
      })
    ).status(),
  ).toBe(409);
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "undoHistory", id: entry.id },
      })
    ).status(),
  ).toBe(200);
  expect(
    (await (await a.get("/api/finance")).json()).transactions.every(
      (t: { kind: string }) => t.kind !== "transfer",
    ),
  ).toBe(true);
  const sharedAdd = await a.post("/api/finance", {
    data: {
      action: "transactions",
      transactions: [
        {
          ...tx,
          id: "shared-paid",
          owner: "shared",
          externalId: "shared-paid",
          amount: -30000,
          description: "Despesa compartilhada",
          date: "2026-11-03",
        },
      ],
    },
  });
  expect(sharedAdd.status()).toBe(200);
  const sharedId = (await sharedAdd.json()).state.transactions.find(
    (t: { owner: string }) => t.owner === "shared",
  ).id;
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "payer", id: sharedId, paidBy: 2 },
      })
    ).status(),
  ).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).transactions[0].paidBy,
  ).toBe(2);
  // Couple settlement: both see each other's name, payers in bulk, settlements can be undone.
  const viewOfB = await (await b.get("/api/finance")).json();
  expect(viewOfB.members).toHaveLength(2);
  expect(
    viewOfB.members.every((m: { name: string }) => m.name.length > 0),
  ).toBe(true);
  const coupleRows = (
    await (
      await a.post("/api/finance", {
        data: {
          action: "transactions",
          transactions: [
            {
              ...tx,
              id: "couple-shared",
              owner: "shared",
              externalId: "couple-shared",
              amount: -20000,
              description: "Rateio API",
              date: "2026-11-04",
              // A payer is kept on shared spending...
              paidBy: 2,
            },
            {
              ...tx,
              id: "couple-private",
              owner: "me",
              externalId: "couple-private",
              amount: -5000,
              description: "Pessoal API",
              date: "2026-11-04",
              // ...and dropped from personal entries.
              paidBy: 2,
            },
          ],
        },
      })
    ).json()
  ).state.transactions;
  const rateio = coupleRows.find(
      (t: { description: string }) => t.description === "Rateio API",
    ),
    pessoal = coupleRows.find(
      (t: { description: string }) => t.description === "Pessoal API",
    );
  expect(rateio.paidBy).toBe(2);
  expect(pessoal.paidBy).toBeUndefined();
  expect(
    (
      await b.post("/api/finance", {
        data: { action: "payers", ids: [rateio.id], paidBy: 1 },
      })
    ).status(),
  ).toBe(200);
  const payerOf = async () =>
    (await (await b.get("/api/finance")).json()).transactions.find(
      (t: { id: string }) => t.id === rateio.id,
    ).paidBy;
  expect(await payerOf()).toBe(1);
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "payers", ids: [pessoal.id], paidBy: 1 },
      })
    ).status(),
  ).toBe(400);
  const settled = await b.post("/api/finance", {
    data: {
      action: "settlement",
      settlement: {
        id: "settle-api",
        date: "2026-11-05",
        amount: 10000,
        from: 2,
        note: "Pix",
      },
    },
  });
  expect(settled.status()).toBe(200);
  expect(
    (await (await a.get("/api/finance")).json()).settlements.some(
      (x: { id: string }) => x.id === "settle-api",
    ),
  ).toBe(true);
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "deleteSettlement", id: "settle-api" },
      })
    ).status(),
  ).toBe(200);
  expect(
    ((await (await b.get("/api/finance")).json()).settlements ?? []).some(
      (x: { id: string }) => x.id === "settle-api",
    ),
  ).toBe(false);
  // Editing keeps the payer unless told otherwise; null clears it.
  const editRateio = (paidBy?: 1 | 2 | null) =>
    a.post("/api/finance", {
      data: {
        action: "edit",
        id: rateio.id,
        changes: {
          description: "Rateio API",
          amount: -20000,
          date: "2026-11-04",
          category: "food",
          owner: "shared",
          ...(paidBy === undefined ? {} : { paidBy }),
        },
      },
    });
  expect((await editRateio()).status()).toBe(200);
  expect(await payerOf()).toBe(1);
  expect((await editRateio(null)).status()).toBe(200);
  expect(await payerOf()).toBeUndefined();
  expect((await editRateio(2)).status()).toBe(200);
  expect(await payerOf()).toBe(2);
  for (const id of [rateio.id, pessoal.id])
    await a.post("/api/finance", { data: { action: "delete", id } });
  // Market indicators are public data and never require a session.
  expect((await request.get("/api/market")).status()).toBe(200);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "importProfile",
          profile: {
            id: "profile-a",
            name: "Banco privado",
            account: "A",
            headers: ["Quando", "Descrição", "Montante"],
            columns: { date: 0, description: 1, amount: 2 },
          },
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).importProfiles,
  ).toHaveLength(0);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "notificationSettings",
          settings: { emailAlerts: false, monthlySummary: true },
        },
      })
    ).status(),
  ).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).notificationSettings
      .monthlySummary,
  ).toBe(false);
  expect(
    (
      await b.post("/api/mail-settings", {
        data: { appPassword: "abcdefghijklmnop" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await a.post("/api/mail-settings", { data: { appPassword: "invalid" } })
    ).status(),
  ).toBe(400);
  expect((await a.get("/api/maintenance")).status()).toBe(401);
  if (process.env.BLOB_READ_WRITE_TOKEN && process.env.BACKUP_ENCRYPTION_KEY) {
    const snapshotResponse = await a.post("/api/snapshots", { data: {} });
    expect(snapshotResponse.status(), await snapshotResponse.text()).toBe(200);
    const snapshot = (await snapshotResponse.json()).snapshot;
    expect((await b.get("/api/snapshots?id=" + snapshot.id)).status()).toBe(
      404,
    );
    const preview = (
      await (await a.get("/api/snapshots?id=" + snapshot.id)).json()
    ).state;
    expect(preview.transactions).toHaveLength(3);
    expect(preview.importProfiles).toHaveLength(1);
    await a.post("/api/finance", {
      data: { action: "delete", id: pairOut.id },
    });
    const restoredSnapshot = await a.post("/api/finance", {
      data: { action: "restoreSnapshot", id: snapshot.id },
    });
    expect(restoredSnapshot.status(), await restoredSnapshot.text()).toBe(200);
    expect((await restoredSnapshot.json()).state.transactions).toHaveLength(3);
    const restoredAgain = await a.post("/api/finance", {
      data: { action: "restoreSnapshot", id: snapshot.id },
    });
    expect(restoredAgain.status()).toBe(200);
    expect((await restoredAgain.json()).state.transactions).toHaveLength(3);
  }
  // Pessoas da casa: a casa de teste já tem dois membros e um convidado.
  expect((await request.get("/api/household")).status()).toBe(401);
  const house = await (await a.get("/api/household")).json();
  expect(
    house.people.map((p: { slot: number; you: boolean }) => [p.slot, p.you]),
  ).toEqual([
    [1, true],
    [2, false],
    [0, false],
  ]);
  expect(house.people[1].email).toBe("test-b@example.test");
  expect(house.name).toBe("Casa de teste");
  const rename = async (data: object) =>
    (await a.fetch("/api/household", { method: "PATCH", data })).json();
  expect(await rename({ houseName: " Casa  nova " })).toEqual({
    name: "Casa nova",
  });
  expect(await rename({ myName: "Ana" })).toEqual({ myName: "Ana" });
  const renamed = await (await a.get("/api/household")).json();
  expect([renamed.name, renamed.people[0].name]).toEqual(["Casa nova", "Ana"]);
  expect(
    (
      await a.fetch("/api/household", {
        method: "PATCH",
        data: { myName: "A" },
      })
    ).status(),
  ).toBe(400);
  await rename({ houseName: "Casa de teste" });
  await rename({ myName: "Pessoa A" });
  expect(house.canManage).toBe(true);
  expect(house.next).toBeNull();
  expect(
    (
      await a.post("/api/household", { data: { email: "fourth@example.test" } })
    ).status(),
  ).toBe(409);
  expect(
    (
      await a.post("/api/household", {
        data: { email: "fourth@example.test" },
        headers: { Origin: "https://example.test" },
      })
    ).status(),
  ).toBe(403);
  // Agenda pessoal: fica nas preferências de quem criou e nunca chega ao outro membro.
  const soon = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  const personalSaved = await a.post("/api/finance", {
    data: {
      action: "personalSchedule",
      schedule: {
        payments: [
          {
            id: "pp-1",
            name: "Dentista particular",
            amount: 20000,
            date: soon,
            paid: false,
            category: "health",
          },
        ],
        inflows: [],
      },
    },
  });
  expect(personalSaved.status(), await personalSaved.text()).toBe(200);
  expect((await personalSaved.json()).state.personalSchedule.payments).toHaveLength(1);
  const partnerSees = await (await b.get("/api/finance")).json();
  expect(partnerSees.personalSchedule).toBeUndefined();
  expect(JSON.stringify(partnerSees)).not.toContain("Dentista particular");
  const paidPersonal = await a.post("/api/finance", {
    data: {
      action: "calendarPaid",
      kind: "payment",
      id: "pp-1",
      date: soon,
      paid: true,
      record: true,
      personal: true,
    },
  });
  expect(paidPersonal.status(), await paidPersonal.text()).toBe(200);
  const recorded = (await paidPersonal.json()).state.transactions.find(
    (t: { description: string }) => t.description === "Dentista particular",
  );
  expect([recorded.owner, recorded.category]).toEqual(["me", "health"]);
  expect(
    JSON.stringify((await (await b.get("/api/finance")).json()).transactions),
  ).not.toContain("Dentista particular");

  // Link de agenda: mostra os itens de quem o criou e para de funcionar ao ser desativado.
  const feed = await (await a.post("/api/calendar", { data: {} })).json();
  const feedPath = new URL(feed.url).pathname;
  const ics = await a.get(feedPath, { headers: { Origin: "" } });
  expect(ics.status()).toBe(200);
  expect(ics.headers()["content-type"]).toContain("text/calendar");
  expect(await ics.text()).toContain("Dentista particular");
  const partnerFeed = await (await b.post("/api/calendar", { data: {} })).json();
  expect(
    await (await b.get(new URL(partnerFeed.url).pathname)).text(),
  ).not.toContain("Dentista particular");
  expect((await a.delete("/api/calendar", { data: {} })).status()).toBe(200);
  expect((await a.get(feedPath)).status()).toBe(404);
  expect((await request.get("/api/calendar/feed/nao-existe.ics")).status()).toBe(404);
  await b.delete("/api/calendar", { data: {} });
  await a.post("/api/finance", {
    data: { action: "personalSchedule", schedule: { payments: [], inflows: [] } },
  });

  // Planos de compra: comprar lança a despesa compartilhada e guarda o bem.
  const currentPlanning = (await (await a.get("/api/finance")).json())
    .planning ?? { incomes: [0, 0], goals: [], bills: [], cards: [], payments: [] };
  const withPurchase = {
    ...currentPlanning,
    purchases: [
      {
        id: "api-purchase",
        name: "Cafeteira API",
        price: 50000,
        priority: "high",
        wantedBy: 0,
        saved: 50000,
        createdAt: "2026-12-01",
      },
    ],
  };
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "planning", planning: withPurchase },
      })
    ).status(),
  ).toBe(200);
  const bought = await a.post("/api/finance", {
    data: {
      action: "purchaseBought",
      id: "api-purchase",
      input: {
        date: "2026-12-01",
        price: 48000,
        // Asked to count as spending (the default keeps it in the plans only).
        record: true,
        owner: "shared",
        paidBy: 1,
        payment: { method: "account" },
      },
    },
  });
  expect(bought.status(), await bought.text()).toBe(200);
  const afterBuy = await bought.json();
  expect(afterBuy.inserted).toBe(1);
  expect(afterBuy.state.planning.purchases[0].bought.recorded).toBe(true);
  expect(afterBuy.state.planning.purchases[0].bought.price).toBe(48000);
  expect(
    (await (await b.get("/api/finance")).json()).transactions.some(
      (t: { description: string; amount: number }) =>
        t.description === "Cafeteira API" && t.amount === -48000,
    ),
  ).toBe(true);
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "purchaseBought",
          id: "api-purchase",
          input: {
            date: "2026-12-01",
            price: 1,
            owner: "shared",
            payment: { method: "account" },
          },
        },
      })
    ).status(),
  ).toBe(404);
  // Taken out of the spending: the entry goes, the good stays in the plans.
  const out = await a.post("/api/finance", {
    data: { action: "purchaseUnrecord", id: "api-purchase" },
  });
  expect(out.status(), await out.text()).toBe(200);
  const afterOut = await out.json();
  expect(afterOut.state.planning.purchases[0].bought.recorded).toBe(false);
  expect(
    (await (await b.get("/api/finance")).json()).transactions.some(
      (t: { description: string }) => t.description === "Cafeteira API",
    ),
  ).toBe(false);
  expect(
    (
      await a.post("/api/finance", {
        data: { action: "purchaseUnrecord", id: "api-purchase" },
      })
    ).status(),
  ).toBe(404);
  // An entry left by a good removed earlier: found and taken out on the server.
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "transactions",
          transactions: [{ id: "orphan-api", date: "2026-12-03", description: "Mesa órfã API", amount: -30000, category: "other", owner: "shared", account: "Conta principal", kind: "expense", externalId: "purchase:gone-api:1" }],
        },
      })
    ).status(),
  ).toBe(200);
  expect((await a.post("/api/finance", { data: { action: "purchaseOrphansRemove" } })).status()).toBe(200);
  expect(
    (await (await b.get("/api/finance")).json()).transactions.some(
      (t: { description: string }) => t.description === "Mesa órfã API",
    ),
  ).toBe(false);
  await a.post("/api/finance", {
    data: { action: "planning", planning: { ...currentPlanning, purchases: [] } },
  });

  for (const row of (await (await a.get("/api/finance")).json()).transactions)
    await a.post("/api/finance", { data: { action: "delete", id: row.id } });
  await a.post("/api/auth/sign-out", { data: {} });
  expect((await a.get("/api/finance")).status()).toBe(401);
  await a.dispose();
  await b.dispose();
});

test("API: acesso convidado usa dados compartilhados sem entrar no rateio", async () => {
  const guest = await requestFactory.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Origin: origin },
  });
  const login = await guest.post("/api/auth/sign-in/email", {
    data: {
      email: "test-c@example.test",
      password: "TestOnly-Long-Password-2026",
    },
  });
  expect(login.status(), await login.text()).toBe(200);
  const initial = await (await guest.get("/api/finance")).json();
  expect(initial.viewerSlot).toBe(0);
  expect(initial.members).toHaveLength(2);
  const row = {
    id: "guest-private",
    date: "2026-11-03",
    description: "Privado do convidado",
    amount: -1200,
    category: "food",
    owner: "me",
    account: "Conta teste convidado",
    externalId: "guest-private",
  };
  const shared = {
    ...row,
    id: "guest-shared",
    description: "Lançamento compartilhado do convidado",
    owner: "shared",
    externalId: "guest-shared",
  };
  const added = await guest.post("/api/finance", {
    data: { action: "transactions", transactions: [row, shared] },
  });
  expect(added.status(), await added.text()).toBe(200);
  const after = await (await guest.get("/api/finance")).json();
  expect(after.transactions.map((t: { description: string }) => t.description))
    .toContain("Privado do convidado");
  expect(after.transactions.map((t: { description: string }) => t.description))
    .toContain("Lançamento compartilhado do convidado");
  expect(after.members).toHaveLength(2);
  // O convidado vê quem está na casa, sem os e-mails dos membros, e não adiciona ninguém.
  const asGuest = await (await guest.get("/api/household")).json();
  expect(asGuest.canManage).toBe(false);
  expect(asGuest.next).toBeNull();
  expect(
    asGuest.people.map((p: { email: string | null }) => p.email),
  ).toEqual([null, null, "test-c@example.test"]);
  expect(
    (
      await guest.post("/api/household", {
        data: { email: "fourth@example.test" },
      })
    ).status(),
  ).toBe(403);
  // Os testes de interface seguintes contam os lançamentos compartilhados da casa.
  for (const t of after.transactions.filter((t: { externalId: string }) =>
    ["guest-private", "guest-shared"].includes(t.externalId),
  ))
    await guest.post("/api/finance", { data: { action: "delete", id: t.id } });
  await guest.dispose();
});

test("API: 2FA exige segundo fator e código de recuperação não pode ser reutilizado", async () => {
  const { createHmac } = await import("node:crypto");
  const client = await requestFactory.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Origin: origin },
  });
  const password = "TestOnly-Long-Password-2026",
    email = "test-a@example.test";
  expect(
    (
      await client.post("/api/auth/sign-in/email", {
        data: { email, password },
      })
    ).status(),
  ).toBe(200);
  const response = await client.post("/api/auth/two-factor/enable", {
    data: { password },
  });
  expect(response.status(), await response.text()).toBe(200);
  const setup = await response.json();
  const secret = new URL(setup.totpURI).searchParams.get("secret")!;
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const char of secret.replace(/=+$/, "").toUpperCase())
    bits += alphabet.indexOf(char).toString(2).padStart(5, "0");
  const key = Buffer.from(
    Array.from({ length: Math.floor(bits.length / 8) }, (_, i) =>
      parseInt(bits.slice(i * 8, i * 8 + 8), 2),
    ),
  );
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const hash = createHmac("sha1", key).update(counter).digest(),
    offset = hash[hash.length - 1] & 15;
  const code = String(
    (hash.readUInt32BE(offset) & 0x7fffffff) % 1000000,
  ).padStart(6, "0");
  const verified = await client.post("/api/auth/two-factor/verify-totp", {
    data: { code },
  });
  expect(verified.status(), await verified.text()).toBe(200);
  const challenge = await requestFactory.newContext({
    baseURL: origin,
    extraHTTPHeaders: { Origin: origin },
  });
  const login = await challenge.post("/api/auth/sign-in/email", {
    data: { email, password },
  });
  expect((await login.json()).twoFactorRedirect).toBe(true);
  expect((await challenge.get("/api/finance")).status()).toBe(401);
  const recovery = await challenge.post(
    "/api/auth/two-factor/verify-backup-code",
    { data: { code: setup.backupCodes[0] } },
  );
  expect(recovery.status(), await recovery.text()).toBe(200);
  expect((await challenge.get("/api/finance")).status()).toBe(200);
  await challenge.post("/api/auth/sign-out", { data: {} });
  await challenge.post("/api/auth/sign-in/email", {
    data: { email, password },
  });
  expect(
    (
      await challenge.post("/api/auth/two-factor/verify-backup-code", {
        data: { code: setup.backupCodes[0] },
      })
    ).ok(),
  ).toBeFalsy();
  expect((await challenge.get("/api/finance")).status()).toBe(401);
  expect(
    (
      await client.post("/api/auth/two-factor/disable", { data: { password } })
    ).status(),
  ).toBe(200);
  await client.dispose();
  await challenge.dispose();
});

test("API: comprovante segue a visibilidade do lançamento; nota fiscal só .gov.br; versão", async () => {
  const client = (ip: string) =>
    requestFactory.newContext({
      baseURL: origin,
      extraHTTPHeaders: { Origin: origin, "x-forwarded-for": ip },
    });
  const a = await client("203.0.113.81"),
    b = await client("203.0.113.82");
  for (const [c, email] of [
    [a, "test-a@example.test"],
    [b, "test-b@example.test"],
  ] as const)
    expect(
      (
        await c.post("/api/auth/sign-in/email", {
          data: { email, password: "TestOnly-Long-Password-2026" },
        })
      ).status(),
    ).toBe(200);
  // A 1×1 JPEG.
  const jpeg =
    "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
  const upload = async () => {
    const res = await a.post("/api/receipts", { data: { image: jpeg } });
    expect(res.status(), await res.text()).toBe(200);
    return (await res.json()).id as string;
  };
  expect(
    (await a.post("/api/receipts", { data: { image: "data:image/jpeg;base64,AAAA" } })).status(),
  ).toBe(400);
  const personal = await upload(),
    shared = await upload();
  const entry = (id: string, owner: "me" | "shared", receiptId: string) => ({
    id,
    date: "2026-11-05",
    description: `Comprovante ${owner}`,
    amount: -1000,
    category: "food",
    owner,
    account: "Conta principal",
    externalId: `receipt-test:${id}`,
    receiptId,
  });
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "transactions",
          transactions: [entry("rc-me", "me", personal), entry("rc-shared", "shared", shared)],
        },
      })
    ).status(),
  ).toBe(200);
  // An entry cannot point to a receipt that is not the household's.
  expect(
    (
      await b.post("/api/finance", {
        data: { action: "transactions", transactions: [entry("rc-x", "shared", "nao-existe")] },
      })
    ).status(),
  ).toBe(400);
  expect((await a.get(`/api/receipts/${personal}`)).headers()["content-type"]).toBe("image/jpeg");
  // B sees the shared entry's receipt, never the one of A's personal entry.
  expect((await b.get(`/api/receipts/${shared}`)).status()).toBe(200);
  expect((await b.get(`/api/receipts/${personal}`)).status()).toBe(404);
  expect((await (await requestFactory.newContext({ baseURL: origin })).get(`/api/receipts/${shared}`)).status()).toBe(401);
  // Only who sent it removes it.
  await b.delete(`/api/receipts/${shared}`);
  expect((await a.get(`/api/receipts/${shared}`)).status()).toBe(200);
  const saved = (await (await a.get("/api/finance")).json()) as {
    transactions: { id: string; externalId?: string }[];
  };
  for (const t of saved.transactions.filter((t) =>
    t.externalId?.startsWith("receipt-test:"),
  ))
    await a.post("/api/finance", { data: { action: "delete", id: t.id } });
  await a.delete(`/api/receipts/${personal}`);
  await a.delete(`/api/receipts/${shared}`);

  expect(
    (await a.post("/api/nfce", { data: { text: "https://127.0.0.1:3001/api/health" } })).status(),
  ).toBe(400);
  expect(
    (await a.post("/api/nfce", { data: { text: "http://169.254.169.254/latest" } })).status(),
  ).toBe(400);
  expect((await (await requestFactory.newContext({ baseURL: origin })).get("/api/version")).ok()).toBe(true);
});

test("API: lançamentos com data futura vão para A pagar e A receber, respeitando quem vê", async () => {
  const client = (ip: string) =>
    requestFactory.newContext({
      baseURL: origin,
      extraHTTPHeaders: { Origin: origin, "x-forwarded-for": ip },
    });
  const a = await client("203.0.113.83"),
    b = await client("203.0.113.84");
  for (const [c, email] of [
    [a, "test-a@example.test"],
    [b, "test-b@example.test"],
  ] as const)
    expect(
      (
        await c.post("/api/auth/sign-in/email", {
          data: { email, password: "TestOnly-Long-Password-2026" },
        })
      ).status(),
    ).toBe(200);
  const day = (offset: number) =>
    new Date(Date.now() + offset * 86400000).toLocaleDateString("sv-SE", {
      timeZone: "America/Cuiaba",
    });
  const entry = (key: string, extra: Record<string, unknown>) => ({
    id: key,
    description: `Previsto ${key}`,
    category: "home",
    account: "Conta principal",
    externalId: `planned-test:${key}`,
    owner: "shared",
    ...extra,
  });
  expect(
    (
      await a.post("/api/finance", {
        data: {
          action: "transactions",
          transactions: [
            entry("aluguel", { date: day(5), amount: -150000, paidBy: 2 }),
            entry("freela", { date: day(6), amount: 50000, kind: "income", category: "income", owner: "me" }),
            entry("passado", { date: day(-1), amount: -2000 }),
          ],
        },
      })
    ).status(),
  ).toBe(200);
  type Snapshot = {
    transactions: { id: string; externalId?: string }[];
    planning?: { payments?: { name: string; paidBy?: number }[] };
    personalSchedule?: { inflows: { name: string }[] };
  };
  const read = async (c: typeof a) => (await (await c.get("/api/finance")).json()) as Snapshot;
  const idOf = (s: Snapshot, key: string) =>
    s.transactions.find((t) => t.externalId === `planned-test:${key}`)?.id;
  let mine = await read(a);
  const ids = ["aluguel", "freela", "passado"].map((k) => idOf(mine, k)!);
  // B cannot move A's personal entry: it does not exist for B.
  expect(
    (await b.post("/api/finance", { data: { action: "moveToSchedule", ids: [ids[1]] } })).status(),
  ).toBe(400);
  const moved = await a.post("/api/finance", { data: { action: "moveToSchedule", ids } });
  expect(moved.status(), await moved.text()).toBe(200);
  mine = await read(a);
  // The past entry happened already: it stays a launch.
  expect(idOf(mine, "aluguel")).toBeUndefined();
  expect(idOf(mine, "freela")).toBeUndefined();
  expect(idOf(mine, "passado")).toBeDefined();
  expect(mine.planning?.payments?.find((p) => p.name === "Previsto aluguel")?.paidBy).toBe(2);
  expect(mine.personalSchedule?.inflows.some((i) => i.name === "Previsto freela")).toBe(true);
  const partner = await read(b);
  expect(partner.planning?.payments?.some((p) => p.name === "Previsto aluguel")).toBe(true);
  expect(JSON.stringify(partner)).not.toContain("Previsto freela");
  // Clean up for the other tests.
  await a.post("/api/finance", { data: { action: "delete", id: idOf(mine, "passado") } });
  const planning = (await read(a)).planning as Record<string, unknown> & {
    payments?: { name: string }[];
  };
  await a.post("/api/finance", {
    data: {
      action: "planning",
      planning: { ...planning, payments: (planning.payments ?? []).filter((p) => p.name !== "Previsto aluguel") },
    },
  });
  await a.post("/api/finance", {
    data: { action: "personalSchedule", schedule: { payments: [], inflows: [] } },
  });
});
test("API: etiquetas, observação, subcategorias e filtros salvos (só de quem salvou)", async () => {
  const client = (ip: string) =>
    requestFactory.newContext({
      baseURL: origin,
      extraHTTPHeaders: { Origin: origin, "x-forwarded-for": ip },
    });
  const a = await client("203.0.113.85"),
    b = await client("203.0.113.86");
  for (const [c, email] of [
    [a, "test-a@example.test"],
    [b, "test-b@example.test"],
  ] as const)
    expect(
      (
        await c.post("/api/auth/sign-in/email", {
          data: { email, password: "TestOnly-Long-Password-2026" },
        })
      ).status(),
    ).toBe(200);
  type Tx = { id: string; externalId?: string; tags?: string[]; note?: string; description: string };
  type Snapshot = {
    transactions: Tx[];
    categories: { id: string; name: string; parent?: string }[];
    savedFilters?: { name: string }[];
    forecastAssumptions?: { off: string[] };
  };
  const read = async (c: typeof a) => (await (await c.get("/api/finance")).json()) as Snapshot;
  const post = (c: typeof a, data: Record<string, unknown>) => c.post("/api/finance", { data });
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Cuiaba" });
  expect(
    (
      await post(a, {
        action: "transactions",
        transactions: [
          {
            id: "tags-1",
            date: today,
            description: "Pousada Floripa",
            amount: -80000,
            category: "leisure",
            owner: "shared",
            account: "Conta principal",
            externalId: "tags-test:1",
            tags: ["viagem-floripa"],
            note: "2 diárias",
          },
        ],
      })
    ).status(),
  ).toBe(200);
  const find = (s: Snapshot) => s.transactions.find((t) => t.externalId === "tags-test:1")!;
  const saved = find(await read(a));
  expect(saved.tags).toEqual(["viagem-floripa"]);
  expect(saved.note).toBe("2 diárias");
  // Shared entry: the partner sees the tags too.
  expect(find(await read(b)).tags).toEqual(["viagem-floripa"]);
  const base = {
    description: saved.description,
    amount: -80000,
    date: today,
    category: "leisure",
    owner: "shared",
  };
  let res = await post(a, {
    action: "edit",
    id: saved.id,
    changes: { ...base, tags: ["viagem-floripa", "praia"], note: null },
  });
  expect(res.status(), await res.text()).toBe(200);
  let now = find(await read(a));
  expect(now.tags).toEqual(["viagem-floripa", "praia"]);
  expect(now.note).toBeUndefined();
  // An edit that does not send them (attaching a receipt) keeps them.
  expect((await post(a, { action: "edit", id: saved.id, changes: base })).status()).toBe(200);
  expect(find(await read(a)).tags).toEqual(["viagem-floripa", "praia"]);
  expect(
    (await post(a, { action: "edit", id: saved.id, changes: { ...base, tags: ["com espaço"] } })).status(),
  ).toBe(400);
  expect((await post(a, { action: "edit", id: saved.id, changes: { ...base, tags: [] } })).status()).toBe(200);
  now = find(await read(a));
  expect(now.tags).toBeUndefined();

  // Subcategories: one level, seen by the whole household.
  const deliveryId = `delivery-${Date.now()}`;
  res = await post(a, {
    action: "category",
    category: { id: deliveryId, name: `Delivery ${Date.now()}`, color: "#ff8800", parent: "food" },
  });
  expect(res.status(), await res.text()).toBe(200);
  expect((await read(b)).categories.find((c) => c.id === deliveryId)?.parent).toBe("food");
  expect((await post(a, { action: "categoryParent", id: "home", parent: deliveryId })).status()).toBe(400);
  expect((await post(a, { action: "categoryParent", id: "food", parent: "home" })).status()).toBe(400);
  expect((await post(a, { action: "categoryParent", id: "nope", parent: null })).status()).toBe(400);
  expect((await post(a, { action: "categoryParent", id: deliveryId, parent: null })).status()).toBe(200);
  expect((await read(a)).categories.find((c) => c.id === deliveryId)?.parent).toBeUndefined();
  expect((await post(a, { action: "categoryParent", id: deliveryId, parent: "food" })).status()).toBe(200);

  // Saved filters are private to whoever saved them.
  res = await post(a, {
    action: "savedFilters",
    filters: [
      {
        id: "f1",
        name: "Viagem secreta",
        filters: { query: "#viagem", category: "all", type: "expense", account: "all", min: "", max: "", from: "", to: "" },
      },
    ],
  });
  expect(res.status(), await res.text()).toBe(200);
  expect((await read(a)).savedFilters?.map((f) => f.name)).toEqual(["Viagem secreta"]);
  const partner = await read(b);
  expect(partner.savedFilters ?? []).toEqual([]);
  expect(JSON.stringify(partner)).not.toContain("Viagem secreta");

  // Forecast switches: the household's (the day-to-day estimate) are the same
  // for both; one with no shared entry behind it may be personal and stays private.
  res = await post(a, {
    action: "forecastAssumptions",
    assumptions: { off: ["in:salario secreto", "daily"] },
  });
  expect(res.status(), await res.text()).toBe(200);
  expect((await read(a)).forecastAssumptions?.off).toEqual(["daily", "in:salario secreto"]);
  const other = await read(b);
  expect(other.forecastAssumptions?.off).toEqual(["daily"]);
  expect(JSON.stringify(other)).not.toContain("salario secreto");
  // B turns the estimate back on: A's forecast follows, A's private switch stays.
  expect((await post(b, { action: "forecastAssumptions", assumptions: { off: [] } })).status()).toBe(200);
  expect((await read(a)).forecastAssumptions?.off).toEqual(["in:salario secreto"]);
  expect(
    (
      await post(a, {
        action: "forecastAssumptions",
        assumptions: { off: Array.from({ length: 101 }, (_, i) => `out:${i}`) },
      })
    ).status(),
  ).toBe(400);

  // Clean up for the other tests.
  await post(a, { action: "delete", id: saved.id });
  await post(a, { action: "categoryParent", id: deliveryId, parent: null });
  await post(a, { action: "savedFilters", filters: [] });
  await post(a, { action: "forecastAssumptions", assumptions: { off: [] } });
});

test("API: cada um salva só a própria chave Pix; o casal vê as duas, o convidado nenhuma", async () => {
  const client = (ip: string) =>
    requestFactory.newContext({
      baseURL: origin,
      extraHTTPHeaders: { Origin: origin, "x-forwarded-for": ip },
    });
  const a = await client("203.0.113.91"),
    b = await client("203.0.113.92"),
    guest = await client("203.0.113.93");
  for (const [c, email] of [
    [a, "test-a@example.test"],
    [b, "test-b@example.test"],
    [guest, "test-c@example.test"],
  ] as const)
    expect(
      (
        await c.post("/api/auth/sign-in/email", {
          data: { email, password: "TestOnly-Long-Password-2026" },
        })
      ).status(),
    ).toBe(200);
  type Snapshot = {
    pixKeys?: { slot: number; key: string; city?: string }[];
    planning?: Record<string, unknown>;
  };
  const read = async (c: typeof a) => (await (await c.get("/api/finance")).json()) as Snapshot;
  const post = (c: typeof a, data: Record<string, unknown>) => c.post("/api/finance", { data });
  // Only valid keys, already normalized, are accepted.
  expect((await post(a, { action: "pixKey", pix: { key: "529.982.247-25" } })).status()).toBe(400);
  expect((await post(a, { action: "pixKey", pix: { key: "52998224726" } })).status()).toBe(400);
  expect((await post(a, { action: "pixKey", pix: { key: "65999998888" } })).status()).toBe(400);
  let res = await post(a, { action: "pixKey", pix: { key: "52998224725", city: "Cuiabá" } });
  expect(res.status(), await res.text()).toBe(200);
  res = await post(b, { action: "pixKey", pix: { key: "+5565999998888" } });
  expect(res.status(), await res.text()).toBe(200);
  // A household setting: both members see both keys, each under its owner's slot.
  const both = [
    { slot: 1, key: "52998224725", city: "Cuiabá" },
    { slot: 2, key: "+5565999998888" },
  ];
  expect((await read(a)).pixKeys).toEqual(both);
  expect((await read(b)).pixKeys).toEqual(both);
  // The invited guest neither sees nor sets them; their saves keep the keys.
  const asGuest = await read(guest);
  expect(asGuest.pixKeys).toBeUndefined();
  expect(JSON.stringify(asGuest)).not.toContain("52998224725");
  expect((await post(guest, { action: "pixKey", pix: { key: "ana@example.com" } })).status()).toBe(403);
  const planning = asGuest.planning ?? { incomes: [0, 0], goals: [], bills: [], cards: [], payments: [] };
  res = await post(guest, { action: "planning", planning });
  expect(res.status(), await res.text()).toBe(200);
  expect(JSON.stringify(await res.json())).not.toContain("+5565999998888");
  expect((await read(a)).pixKeys).toEqual(both);
  // Removing touches only the viewer's own key.
  expect((await post(b, { action: "pixKey", pix: null })).status()).toBe(200);
  expect((await read(a)).pixKeys).toEqual([both[0]]);
  expect((await post(a, { action: "pixKey", pix: null })).status()).toBe(200);
  expect((await read(b)).pixKeys).toBeUndefined();
  for (const c of [a, b, guest]) await c.dispose();
});

import assert from "node:assert/strict";
import { parseCustomerSnippet } from "../lib/customerSnippet";

// Synthetic fixtures reproducing the two CRM layouts, without real customer data.
const compact = `Sample, Jordan\n2128 NW 138th Ter\nPembroke Pines, FL  33028\n(954)612-0100\nSU/SFL Impact\nProspect # 002026`;
const labelled = `Customer Info Section\nName\nSample, Jordan\nPhone\n☎ (954)612-0100 Home\nEmail\njordan@example.com\nsecond@example.org\nAddress\n2128 NW 138th Ter\nPembroke Pines, FL 33028\nCust Info\nSU/SFL Impact`;
const contact = { name: "Jordan Sample", address: "2128 NW 138th Ter", city: "Pembroke Pines", state: "FL", zip: "33028", phone: "954-612-0100" };
assert.deepEqual(parseCustomerSnippet(compact), { ...contact, crmNumber: "002026" });
assert.deepEqual(parseCustomerSnippet(labelled), { ...contact, email: "jordan@example.com" });
assert.deepEqual(parseCustomerSnippet(`Customer Info Section\nName    Address\nSample, Jordan    2128 NW 138th Ter\nPembroke Pines, FL 33028\nPhone: (954) 612-0100 Home\nEmail: jordan@example.com\nCust Info: SU/SFL Impact`), { ...contact, email: "jordan@example.com" });
assert.deepEqual(parseCustomerSnippet(`Sample, Jordan\n2128 NW 138th Ter\nPembroke Pines, FL 33028\n(954)612-0100\nPropsect # 00042`), { ...contact, crmNumber: "00042" });
assert.deepEqual(parseCustomerSnippet(`Job #\nCRM-0012\nTax Folio: 987654321\nSubdivision: North Gardens\nLegal Description: LOT 4 BLOCK 7\nLocal Job # 999`), { crmNumber: "CRM-0012" });
assert.deepEqual(parseCustomerSnippet(`SU/SFL Impact\n202612\n33028\nSubdivision: Test Village\nFolio # 1234567890`), {});
assert.deepEqual(parseCustomerSnippet(`Name: Anne-Marie O’Neil\nAddress: 42 Main St #2\nCity: Lake Mary\nState: fl\nZIP Code: 32746-0123\nPhone: +1 (407) 555-0101\nEmail: anne@example.com\nJob Number: 0007`), {name:"Anne-Marie O’Neil",address:"42 Main St #2",city:"Lake Mary",state:"FL",zip:"32746-0123",phone:"407-555-0101",email:"anne@example.com",crmNumber:"0007"});
assert.deepEqual(parseCustomerSnippet(""), {});
assert.deepEqual(parseCustomerSnippet(`Name: Jordan Sample\nCust Info\nSU/SFL Impact\nJob #: 42`), {name:"Jordan Sample", crmNumber:"42"});
console.log("9 customer snippet parser tests passed.");

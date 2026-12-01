// compile.mjs - compile ../contracts/DcaCounter.sol to
// ../contracts/DcaCounter.json (ABI + creation bytecode) with solc-js.
// Run once, commit the artifact:  node compile.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import solc from "solc";

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTRACTS = join(HERE, "..", "contracts");
const source = readFileSync(join(CONTRACTS, "DcaCounter.sol"), "utf8");
const input = {
  language: "Solidity",
  sources: { "DcaCounter.sol": { content: source } },
  settings: { outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } },
};
const out = JSON.parse(solc.compile(JSON.stringify(input)));
const errors = (out.errors ?? []).filter((e) => e.severity === "error");
if (errors.length) { console.error(errors.map((e) => e.formattedMessage).join("\n")); process.exit(1); }
const c = out.contracts["DcaCounter.sol"].DcaCounter;
const artifact = { contractName: "DcaCounter", solc: solc.version(), abi: c.abi, bytecode: `0x${c.evm.bytecode.object}` };
writeFileSync(join(CONTRACTS, "DcaCounter.json"), JSON.stringify(artifact, null, 2) + "\n");
console.log(`compiled DcaCounter with solc ${solc.version()}: bytecode ${c.evm.bytecode.object.length / 2} bytes`);

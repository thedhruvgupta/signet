# Signet threat model

A platform moderator needs a match result. A music supervisor needs eligible track IDs. A label and an artist need to know whether their prices overlap. Signet’s answers can omit a playable track or the full submitted prices. Use your own data only on a trusted workstation. The local API receives submitted data in readable form. For recording checks, it receives numeric fingerprints instead of the audio files.

## What each part can read

| Part | What it receives or holds | What it does |
| --- | --- | --- |
| Browser and local API | Clear JSON containing the submitted data. | The browser submits the request. The API validates it and computes the plain reference answer. |
| Default local comparison | The same inputs on the same machine. | The API computes a second answer with JavaScript `BigInt` whole-number arithmetic and compares it with the reference. |
| Local client and key host in Fog mode | Clear inputs, per-batch secret decryption keys, and the returned intermediate values after decryption. | The local reference pass plans the branches and operands. The client encrypts the operands and later decodes intermediate results. The API makes comparisons, selects outputs, and compares the final answer with the plain reference. |
| Remote Niobium Fog worker | Encrypted operands, the arithmetic instructions, encryption settings, and a multiplication evaluation key when needed. This key enables the calculation. The secret decryption key stays on the local host. | The worker performs packed subtraction and multiplication on ciphertext and returns encrypted intermediate values. |

Fog sees the circuit structure, meaning which arithmetic operations it was asked to run. It can observe or infer case sizes through batch counts and packed input sizes. Job timing and account activity are also visible to the service. The demo relies on the local machine and its operator to protect the original inputs, secret keys, and decrypted intermediate values. This is a single trusted key host. The demo provides no two-party confidentiality between an artist and label submitting to that host.

The local API writes temporary operands and the decryption key under a private `client/` directory. It removes the clear operands after encrypting them. The worker reads only the separate `worker/` directory containing ciphertexts, public encryption settings, and any multiplication evaluation key. The API removes both directories during normal cleanup, including errors.

The API sends both final answers back to the caller. In Fog mode, matching outputs and a receipt show that Signet decoded a Fog reply and observed agreement on that request. The receipt carries no signed attestation or independent proof of computation. [Fog setup and receipt fields](../fog/README.md)

## Answers disclose information

The result is part of the disclosure. A deal decision narrows the possible price range. Repeating the check with different offers could reveal a hidden threshold. A sync result reveals which track IDs qualified. A sealed-ghost result on the dispute branch reveals the writer’s name by design. Anyone who can submit that dispute flag in the local demo can exercise that branch. A real deployment would need an authorization decision before exposing it.

Several jobs accept features, work IDs, or fingerprints as inputs. Those jobs answer questions about the submitted data. A feature match cannot by itself establish who made an upload, who owns a recording, or whether somebody supplied the right inputs.

## Listening and copy marks

A listener with playback access can record a speaker, capture playback, or forward an accessible copy. In a future listening workflow, a hardware key would control unlocking. A watermark could identify an issued copy if the mark survives and maps back to an issuance record. The mark identifies the copy. Establishing who made a recording requires separate evidence.

The demo’s marks endpoint takes a recipient type and issues a mark ID. Copy tracing would require a private issuance record that links the ID to a copy and recipient. Hardware unlocking, watermark embedding, and watermark extraction remain future work. The local and Fog computation paths run independently of mark issuance.

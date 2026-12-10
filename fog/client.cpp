#include "wire.h"

#include <cmath>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <vector>

using namespace lbcrypto;
namespace fs = std::filesystem;

static void encrypt_inputs(const fs::path& directory, bool multiply) {
    std::ifstream input(directory / "client" / "operands.txt");
    std::vector<double> left, right;
    int a, b;
    while (input >> a) {
        if (!(input >> b)) throw std::runtime_error("Missing second operand");
        if (a < -127 || a > 127 || b < -127 || b > 127)
            throw std::runtime_error("Operand outside the packed domain");
        left.push_back(a);
        right.push_back(b);
        if (left.size() > 32768) throw std::runtime_error("Too many packed operands");
    }
    if (!input.eof() || left.empty() || left.size() > 32768)
        throw std::runtime_error("Invalid packed operands");

    unsigned slots = 1;
    while (slots < left.size()) slots *= 2;

    CCParams<CryptoContextCKKSRNS> parameters;
    parameters.SetSecurityLevel(HEStd_128_classic);
    parameters.SetRingDim(65536);
    parameters.SetMultiplicativeDepth(1);
    parameters.SetScalingModSize(42);
    parameters.SetFirstModSize(57);
    parameters.SetScalingTechnique(FLEXIBLEAUTO);
    parameters.SetBatchSize(slots);

    auto context = GenCryptoContext(parameters);
    context->Enable(PKE);
    context->Enable(KEYSWITCH);
    context->Enable(LEVELEDSHE);
    const auto keys = context->KeyGen();
    if (!keys.good()) throw std::runtime_error("Could not generate encryption keys");

    if (multiply) {
        context->EvalMultKeyGen(keys.secretKey);
        std::ofstream stream(directory / "worker" / "eval.bin", std::ios::binary);
        if (!context->SerializeEvalMultKey(stream, SerType::BINARY))
            throw std::runtime_error("Could not write evaluation key");
    }
    save(directory / "worker" / "context.bin", context);
    save(directory / "client" / "secret.bin", keys.secretKey);
    save(directory / "worker" / "left.bin", context->Encrypt(keys.publicKey, context->MakeCKKSPackedPlaintext(left)));
    save(directory / "worker" / "right.bin", context->Encrypt(keys.publicKey, context->MakeCKKSPackedPlaintext(right)));
}

static void decrypt_output(const fs::path& directory, const std::string& operation, unsigned count) {
    if (operation != "sub" && operation != "mul") throw std::runtime_error("Unknown result file");
    auto context = load<CryptoContext<DCRTPoly>>(directory / "worker" / "context.bin");
    const auto secret = load<PrivateKey<DCRTPoly>>(directory / "client" / "secret.bin");
    const auto encrypted = load<Ciphertext<DCRTPoly>>(directory / "worker" / (operation + ".bin"));
    if (count == 0 || count > encrypted->GetSlots()) throw std::runtime_error("Invalid result slot count");
    Plaintext plaintext;
    if (!context->Decrypt(secret, encrypted, &plaintext).isValid)
        throw std::runtime_error("Could not decrypt worker result");
    plaintext->SetLength(count);

    std::cout << std::setprecision(16);
    for (double result : plaintext->GetRealPackedValue()) std::cout << result << '\n';
}

int main(int argc, char** argv) {
    try {
        const std::string stage(argc > 1 ? argv[1] : "");
        if (argc == 4 && stage == "encrypt") {
            const std::string operation(argv[3]);
            if (operation != "sub" && operation != "mul" && operation != "both")
                throw std::runtime_error("Unknown encryption operation");
            encrypt_inputs(argv[2], operation != "sub");
        } else if (argc == 5 && stage == "decrypt") {
            size_t used;
            const std::string field(argv[4]);
            const unsigned long count = std::stoul(field, &used);
            if (used != field.size() || count == 0 || count > 32768)
                throw std::runtime_error("Invalid result count");
            decrypt_output(argv[2], argv[3], static_cast<unsigned>(count));
        }
        else throw std::runtime_error("Expected encrypt <folder> <op> or decrypt <folder> <op> <count>");
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}

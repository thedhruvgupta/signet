#include "wire.h"
#include "niobium/compiler.h"

#include <fstream>
#include <iostream>

using namespace lbcrypto;
namespace fs = std::filesystem;

int main(int argc, char** argv) {
    try {
        if (argc < 3) throw std::runtime_error("Expected <folder> <sub|mul|both>");
        const fs::path directory(argv[1]);
        const std::string operation(argv[2]);
        if (operation != "sub" && operation != "mul" && operation != "both")
            throw std::runtime_error("Unknown worker operation");
        const bool difference = operation != "mul";
        const bool product = operation != "sub";

        auto& compiler = niobium::compiler();
        compiler.init(argc, argv);
        compiler.set_program_info("signet-worker", "1.0", "Packed encrypted arithmetic");
        compiler.set_build_info(__FILE__, __LINE__, __TIMESTAMP__);
        niobium::Compiler::CacheParameters parameters;
        parameters.push_back({"operation", operation});
        compiler.cache_parameters(parameters);

        auto context = load<CryptoContext<DCRTPoly>>(directory / "context.bin");
        const auto left = load<Ciphertext<DCRTPoly>>(directory / "left.bin");
        const auto right = load<Ciphertext<DCRTPoly>>(directory / "right.bin");
        if (product) {
            std::ifstream key(directory / "eval.bin", std::ios::binary);
            if (!context->DeserializeEvalMultKey(key, SerType::BINARY))
                throw std::runtime_error("Could not read evaluation key");
        }

        compiler.capture_crypto_context(context);
        compiler.tag_input("left", left);
        compiler.tag_input("right", right);
        if (product) compiler.tag_keys(context);

        if (!compiler.is_cache_valid()) {
            compiler.enable_hollow_mode(compiler.is_hollow_mode());
            compiler.start();
            if (difference) compiler.probe("sub", context->EvalSub(left, right));
            if (product) compiler.probe("mul", context->Compress(context->EvalMult(left, right), 1));
            compiler.stop();
            compiler.enable_hollow_mode(false);
        }

        if (!compiler.replay()) throw std::runtime_error("Encrypted worker replay failed");
        for (const auto* probe : {"sub", "mul"}) {
            if (operation != "both" && operation != probe) continue;
            Ciphertext<DCRTPoly> answer;
            if (!compiler.result(context, probe, answer))
                throw std::runtime_error("Worker returned no encrypted answer");
            save(directory / (std::string(probe) + ".bin"), answer);
        }
    } catch (const std::exception& error) {
        std::cerr << error.what() << '\n';
        return 1;
    }
}

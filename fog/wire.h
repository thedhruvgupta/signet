#pragma once

#include "openfhe.h"
#include "ciphertext-ser.h"
#include "cryptocontext-ser.h"
#include "key/key-ser.h"
#include "scheme/ckksrns/ckksrns-ser.h"

#include <filesystem>
#include <stdexcept>

template<typename T>
void save(const std::filesystem::path& path, const T& value) {
    if (!lbcrypto::Serial::SerializeToFile(path.string(), value, lbcrypto::SerType::BINARY))
        throw std::runtime_error("Could not write " + path.filename().string());
}

template<typename T>
T load(const std::filesystem::path& path) {
    T value;
    if (!lbcrypto::Serial::DeserializeFromFile(path.string(), value, lbcrypto::SerType::BINARY))
        throw std::runtime_error("Could not read " + path.filename().string());
    return value;
}

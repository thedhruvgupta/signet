cmake_minimum_required(VERSION 3.24)
project(signet-fog LANGUAGES CXX)

find_package(NiobiumFhetch CONFIG REQUIRED)

foreach(stage IN ITEMS client worker)
  add_executable(signet-fog-${stage} ${stage}.cpp)
  target_compile_features(signet-fog-${stage} PRIVATE cxx_std_17)
  target_link_libraries(signet-fog-${stage} PRIVATE Niobium::niobium_fhetch)
endforeach()

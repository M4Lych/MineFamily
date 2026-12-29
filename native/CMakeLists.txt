cmake_minimum_required(VERSION 3.22)
project(minefamily LANGUAGES C CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_INTERPROCEDURAL_OPTIMIZATION ON)
include(FetchContent)
FetchContent_Declare(preloader_android
  GIT_REPOSITORY https://github.com/LiteLDev/preloader-android.git
  GIT_TAG cc08b40a31471d3e2dedb267f5f17b28da2b0604)
FetchContent_MakeAvailable(preloader_android)
add_library(minefamily SHARED src/main.cpp)
target_link_libraries(minefamily PRIVATE preloader log)
target_link_options(minefamily PRIVATE -Wl,-z,max-page-size=16384)
target_compile_options(minefamily PRIVATE -O3)

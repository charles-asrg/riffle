# Everything here runs on a normal computer. For the device build see firmware/README.md.
CXXFLAGS = -std=c++17 -Wall -Wextra -Werror -g -fsanitize=address,undefined
CORE = $(wildcard firmware/core/*)

.PHONY: test studio clean
test: build/test_core build/fixture.riffle
	node --test 'studio/test/*.test.mjs'
	build/test_core build/fixture.riffle firmware/test/clock_trace.txt

studio:
	python3 -m http.server 8000 -d studio

build/fixture.riffle: studio/test/write_fixture.mjs studio/js/reel.js
	@mkdir -p build
	node $< $@
build/test_core: firmware/test/test_core.cpp $(CORE)
	@mkdir -p build
	$(CXX) $(CXXFLAGS) -Ifirmware/core firmware/test/test_core.cpp firmware/core/reel.cpp -o $@

clean:
	rm -rf build firmware/build
